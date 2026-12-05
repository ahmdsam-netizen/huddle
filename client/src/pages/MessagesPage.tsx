import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Send,
  Calendar,
  CalendarCheck,
  Clock,
  MapPin,
  Globe,
  Coffee,
  ArrowLeft,
  MessageCircle,
  Check,
  X,
  Pencil,
} from "lucide-react";
import {
  apiFetch,
  formatAvailability,
  formatRelativeDate,
  formatShortTime,
} from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";
import type {
  ConversationDetail,
  ConversationSummary,
  KnowledgeDate,
  KnowledgeDateFormat,
  Message,
} from "../types";

function getDefaultDateTimeInput(): string {
  const d = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  d.setHours(11, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function MessagesPage() {
  const { user, socket, refreshBadges } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramConvoId = searchParams.get("conversationId");

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [activeId, setActiveId] = useState<number | null>(
    paramConvoId ? Number(paramConvoId) : null
  );

  const [thread, setThread] = useState<ConversationDetail | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [knowledgeDates, setKnowledgeDates] = useState<KnowledgeDate[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [propDate, setPropDate] = useState(getDefaultDateTimeInput);
  const [propFormat, setPropFormat] = useState<KnowledgeDateFormat>("virtual");
  const [propPlace, setPropPlace] = useState("");
  const [propNotes, setPropNotes] = useState("");
  const [submittingProp, setSubmittingProp] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const personalizeMessage = useCallback(
    (msg: Message): Message => {
      if (
        msg.type === "system" &&
        msg.metadata?.event === "member_joined" &&
        msg.metadata?.joined_user_id
      ) {
        const isSelf = Number(msg.metadata.joined_user_id) === Number(user?.id);
        return {
          ...msg,
          content: isSelf
            ? "You have joined this Huddle."
            : `${msg.metadata.joined_user_name || "A member"} has joined this Huddle.`,
        };
      }
      return msg;
    },
    [user?.id]
  );

  const loadConversations = useCallback(async () => {
    try {
      const data = await apiFetch<{ conversations: ConversationSummary[] }>("/conversations");
      const list = data.conversations || [];
      setConversations(list);
      return list;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load groups");
      return [];
    } finally {
      setLoadingConvos(false);
    }
  }, []);

  const loadThread = useCallback(
    async (convoId: number | null) => {
      if (!convoId) {
        setThread(null);
        setMessages([]);
        setKnowledgeDates([]);
        return;
      }
      setLoadingThread(true);
      try {
        const data = await apiFetch<{
          conversation: ConversationDetail;
          messages: Message[];
          knowledge_dates: KnowledgeDate[];
        }>(`/conversations/${convoId}/messages`);
        setThread(data.conversation);
        setMessages((data.messages || []).map(personalizeMessage));
        setKnowledgeDates(data.knowledge_dates || []);
        if (data.conversation?.post) {
          const pf = data.conversation.post.format;
          setPropFormat(pf === "in-person" ? "in-person" : "virtual");
          setPropPlace(data.conversation.post.location_or_link || "");
          if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(data.conversation.post.availability || "")) {
            setPropDate(data.conversation.post.availability);
          }
        }
        await loadConversations();
        await refreshBadges();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load conversation");
      } finally {
        setLoadingThread(false);
      }
    },
    [loadConversations, personalizeMessage, refreshBadges]
  );

  useEffect(() => {
    loadConversations().then((list) => {
      if (paramConvoId) {
        setActiveId(Number(paramConvoId));
      } else if (list.length > 0 && window.innerWidth >= 768) {
        setActiveId(list[0].id);
      }
    });
  }, [loadConversations, paramConvoId]);

  useEffect(() => {
    if (activeId) {
      loadThread(activeId);
    }
  }, [activeId, loadThread]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  useEffect(() => {
    if (!socket) return;

    if (activeId) {
      socket.emit("conversation:join", activeId);
    }

    const onNewMessage = async (rawMsg: Message) => {
      const msg = personalizeMessage(rawMsg);
      if (Number(msg.conversation_id) === Number(activeId)) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
        await apiFetch(`/conversations/${activeId}/read`, { method: "POST" }).catch(() => {});
      }
      await loadConversations();
      await refreshBadges();
    };

    const onDateUpdated = ({ conversation_id }: { conversation_id: number }) => {
      if (Number(conversation_id) === Number(activeId)) {
        loadThread(activeId);
      } else {
        loadConversations();
        refreshBadges();
      }
    };

    const onGroupUpdate = () => {
      loadConversations();
      refreshBadges();
      if (activeId) loadThread(activeId);
    };

    socket.on("message:new", onNewMessage);
    socket.on("date:updated", onDateUpdated);
    socket.on("notification:message", onGroupUpdate);
    socket.on("conversation:created", onGroupUpdate);

    return () => {
      if (activeId) {
        socket.emit("conversation:leave", activeId);
      }
      socket.off("message:new", onNewMessage);
      socket.off("date:updated", onDateUpdated);
      socket.off("notification:message", onGroupUpdate);
      socket.off("conversation:created", onGroupUpdate);
    };
  }, [socket, activeId, loadConversations, loadThread, personalizeMessage, refreshBadges]);

  const selectConversation = (id: number) => {
    setActiveId(id);
    setSearchParams({ conversationId: String(id) });
  };

  const handleSendMessage = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !activeId) return;
    setSending(true);
    setError("");
    try {
      const res = await apiFetch<{ message: Message }>(`/conversations/${activeId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: draft }),
      });
      setDraft("");
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id)
          ? prev
          : [...prev, personalizeMessage(res.message)]
      );
      loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  const openScheduleEditor = (existing?: KnowledgeDate | null) => {
    if (existing) {
      if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(existing.scheduled_at || "")) {
        setPropDate(existing.scheduled_at);
      }
      setPropFormat(existing.format === "in-person" ? "in-person" : "virtual");
      setPropPlace(existing.place_or_link || "");
      setPropNotes(existing.notes || "");
    }
    setShowScheduleModal(true);
  };

  const handleScheduleDate = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeId) return;
    setSubmittingProp(true);
    setError("");
    try {
      await apiFetch(`/conversations/${activeId}/date-proposal`, {
        method: "POST",
        body: JSON.stringify({
          scheduled_at: propDate,
          format: propFormat,
          place_or_link: propPlace,
          notes: propNotes,
        }),
      });
      setShowScheduleModal(false);
      setPropNotes("");
      await loadThread(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to schedule date");
    } finally {
      setSubmittingProp(false);
    }
  };

  const handleVoteDate = async (dateId: number, vote: "up" | "down") => {
    if (!activeId) return;
    setError("");
    try {
      await apiFetch(`/conversations/${activeId}/date-proposal/${dateId}/vote`, {
        method: "POST",
        body: JSON.stringify({ vote }),
      });
      await loadThread(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to record vote");
    }
  };

  const handleRespondDate = async (dateId: number, action: "confirm" | "cancel") => {
    if (!activeId) return;
    setError("");
    try {
      await apiFetch(`/conversations/${activeId}/date-proposal/${dateId}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      await loadThread(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update Knowledge Date");
    }
  };

  const confirmedDate = knowledgeDates.find((d) => d.status === "confirmed");
  const pendingDate = knowledgeDates.find((d) => d.status === "proposed");
  const activeDate = confirmedDate || pendingDate || null;
  const unseenGroupsCount = conversations.filter((c) => c.has_unseen).length;
  const isHost = thread?.role === "host";
  const nonHostMembers = (thread?.members || []).filter((m) => m.role !== "host");

  const getVoteStats = (kd: KnowledgeDate | null) => {
    const up = kd?.votes?.up_count || 0;
    const down = kd?.votes?.down_count || 0;
    const totalEligible = Math.max(nonHostMembers.length, up + down, 1);
    const pct = Math.min(100, Math.round((up / totalEligible) * 100));
    return {
      up,
      down,
      totalEligible,
      pct,
      myVote: kd?.votes?.my_vote || null,
      voters: kd?.votes?.voters || [],
    };
  };

  const activeVoteStats = getVoteStats(activeDate);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-[#1F1D1A]">
            Messages
          </h1>
          <p className="text-sm text-[#6D6458] mt-0.5">
            Direct group space for your active Huddles and session scheduling.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#FDF1EC] border border-[#F2C6B6] text-[#B34B2D] text-xs font-medium">
          <span>{error}</span>
          <button onClick={() => setError("")} className="p-0.5">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-[#FFFDF9] border border-[#E6DFD3] rounded-2xl overflow-hidden shadow-2xs grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-190px)] min-h-[520px]">
        {/* Left Conversation Rail */}
        <aside
          className={`md:col-span-5 lg:col-span-4 border-r border-[#EDE7DC] flex flex-col min-h-0 overflow-hidden bg-[#FFFDF9] ${
            activeId ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="px-5 py-3.5 border-b border-[#EDE7DC] flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A7164]">
              Huddle Groups
            </p>
            {unseenGroupsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#C85A3A] text-white text-[10px] font-semibold">
                {unseenGroupsCount} unseen
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#F3EDE3]">
            {loadingConvos ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-16 rounded-xl bg-[#F2ECE2] animate-pulse" />
                ))}
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center">
                <MessageCircle className="w-7 h-7 text-[#9A8F80] mx-auto mb-2.5" />
                <p className="text-sm font-semibold text-[#1F1D1A] mb-1">No active groups</p>
                <p className="text-xs text-[#7A7164] mb-4 leading-relaxed">
                  Join a Huddle from the feed or approve a member request to start a conversation.
                </p>
                <Link
                  to="/feed"
                  className="inline-block px-3.5 py-2 rounded-xl bg-[#1F1D1A] text-white text-xs font-semibold"
                >
                  Browse Feed
                </Link>
              </div>
            ) : (
              conversations.map((c) => {
                const isActive = c.id === activeId;
                const dStatus = c.active_date?.status;
                const otherMembers = c.members.filter((m) => m.id !== user?.id);
                const memberNames =
                  otherMembers.length > 0
                    ? otherMembers.map((m) => m.name.split(" ")[0]).join(", ")
                    : "You";

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectConversation(c.id)}
                    className={`relative w-full px-4 py-3.5 text-left transition-colors flex items-start gap-3 ${
                      isActive ? "bg-[#F6F1E9]" : "hover:bg-[#FAF7F2]"
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-[#1F1D1A]" />
                    )}

                    <div className="flex -space-x-2 shrink-0 pt-0.5">
                      {c.members.slice(0, 3).map((m) => (
                        <Avatar
                          key={m.id}
                          name={m.name}
                          color={m.avatar_color}
                          size="sm"
                          className="ring-2 ring-[#FFFDF9]"
                        />
                      ))}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`text-xs truncate ${
                            c.has_unseen
                              ? "font-semibold text-[#1F1D1A]"
                              : "font-medium text-[#574F45]"
                          }`}
                        >
                          {c.post.title}
                        </p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {c.has_unseen && (
                            <span
                              title="Unseen activity"
                              className="w-2 h-2 rounded-full bg-[#C85A3A]"
                            />
                          )}
                          <span className="text-[11px] text-[#9A8F80]">
                            {formatRelativeDate(c.last_message_at)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-xs font-medium text-[#1F1D1A] truncate">
                          {memberNames}
                        </p>
                        {dStatus === "confirmed" && (
                          <span className="text-[10px] font-semibold text-[#2F5D50] shrink-0">
                            Confirmed
                          </span>
                        )}
                        {dStatus === "proposed" && (
                          <span className="text-[10px] font-semibold text-[#9A6715] shrink-0">
                            Voting
                          </span>
                        )}
                      </div>

                      <p
                        className={`text-xs truncate mt-1 ${
                          c.has_unseen ? "text-[#1F1D1A] font-medium" : "text-[#7A7164]"
                        }`}
                      >
                        {c.last_message_sender_name
                          ? `${c.last_message_sender_name.split(" ")[0]}: ${c.last_message}`
                          : c.last_message || "No messages yet"}
                      </p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Thread Workspace */}
        <section
          className={`md:col-span-7 lg:col-span-8 flex flex-col min-h-0 overflow-hidden bg-[#FCF9F4] ${
            activeId ? "flex" : "hidden md:flex"
          }`}
        >
          {!activeId || !thread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-11 h-11 rounded-2xl bg-[#F3EDE3] flex items-center justify-center mb-3 text-[#7A7164]">
                <Coffee className="w-5 h-5" />
              </div>
              <h3 className="font-display text-xl font-semibold text-[#1F1D1A] mb-1">
                {loadingThread ? "Loading conversation..." : "Select a Huddle"}
              </h3>
              <p className="text-xs text-[#7A7164] max-w-xs leading-relaxed">
                Pick a group on the left to read messages, vote on the host&apos;s timing, and confirm your Knowledge Date.
              </p>
            </div>
          ) : (
            <>
              {/* Minimalist Thread Header */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#EDE7DC] bg-[#FFFDF9] space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(null);
                        setSearchParams({});
                      }}
                      className="md:hidden p-1.5 rounded-lg hover:bg-[#F3EDE3] shrink-0"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-display text-lg font-semibold text-[#1F1D1A] truncate">
                        {thread.post.title}
                      </h2>
                      <div className="flex items-center gap-2 flex-wrap mt-1">
                        {thread.members.map((m) => (
                          <Link
                            key={m.id}
                            to={`/profile/${m.id}`}
                            className="inline-flex items-center gap-1.5 text-xs text-[#574F45] hover:text-[#1F1D1A] transition-colors"
                          >
                            <Avatar
                              name={m.name}
                              color={m.avatar_color}
                              size="xs"
                              className="!w-4 !h-4 !text-[9px]"
                            />
                            <span className="font-medium">{m.name.split(" ")[0]}</span>
                            {m.role === "host" && (
                              <span className="text-[10px] text-[#C85A3A] font-semibold">
                                · Host
                              </span>
                            )}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>

                  {isHost && (
                    <button
                      type="button"
                      onClick={() => openScheduleEditor(activeDate)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DED6C8] bg-white hover:border-[#1F1D1A] text-xs font-semibold text-[#1F1D1A] transition-colors shrink-0"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#C85A3A]" />
                      <span>{confirmedDate ? "Scheduled Date" : "Schedule Date"}</span>
                    </button>
                  )}
                </div>

                {/* Recreated Minimalist Schedule & Voting Card */}
                {activeDate ? (
                  <div className="rounded-xl border border-[#E6DFD3] bg-[#FAF7F2] px-4 py-3 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] ${
                              activeDate.status === "confirmed"
                                ? "text-[#2F5D50]"
                                : "text-[#9A6715]"
                            }`}
                          >
                            {activeDate.status === "confirmed" ? (
                              <>
                                <CalendarCheck className="w-3 h-3" />
                                Confirmed Session
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3" />
                                Host Timing · Voting Open
                              </>
                            )}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                          <span className="font-semibold text-[#1F1D1A]">
                            {formatAvailability(activeDate.scheduled_at)}
                          </span>
                          <span className="text-[#7A7164] inline-flex items-center gap-1">
                            {activeDate.format === "in-person" ? (
                              <Coffee className="w-3 h-3" />
                            ) : (
                              <Globe className="w-3 h-3" />
                            )}
                            {activeDate.format === "in-person" ? "In-Person" : "Virtual"}
                            {activeDate.place_or_link ? ` · ${activeDate.place_or_link}` : ""}
                          </span>
                        </div>
                      </div>

                      {/* Controls: Members vote, Host confirms */}
                      <div className="flex items-center gap-2 shrink-0">
                        {activeDate.status === "proposed" && !isHost && (
                          <div className="inline-flex p-0.5 rounded-lg bg-[#EFE9DE] border border-[#E2D9CA]">
                            <button
                              type="button"
                              onClick={() => handleVoteDate(activeDate.id, "up")}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                                activeVoteStats.myVote === "up"
                                  ? "bg-[#2F5D50] text-white shadow-2xs"
                                  : "text-[#4C453B] hover:text-[#1F1D1A]"
                              }`}
                            >
                              <Check className="w-3 h-3" />
                              Available
                            </button>
                            <button
                              type="button"
                              onClick={() => handleVoteDate(activeDate.id, "down")}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-all ${
                                activeVoteStats.myVote === "down"
                                  ? "bg-[#1F1D1A] text-white shadow-2xs"
                                  : "text-[#6D6458] hover:text-[#1F1D1A]"
                              }`}
                            >
                              <X className="w-3 h-3" />
                              Unavailable
                            </button>
                          </div>
                        )}

                        {activeDate.status === "proposed" && isHost && (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openScheduleEditor(activeDate)}
                              title="Edit timing"
                              className="p-1.5 rounded-lg border border-[#DED6C8] bg-white hover:border-[#1F1D1A] text-[#574F45]"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRespondDate(activeDate.id, "confirm")}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2F5D50] hover:bg-[#254A40] text-white text-[11px] font-semibold transition-colors"
                            >
                              <Check className="w-3 h-3" />
                              Confirm Date
                            </button>
                          </div>
                        )}

                        {activeDate.status === "confirmed" && isHost && (
                          <button
                            type="button"
                            onClick={() => handleRespondDate(activeDate.id, "cancel")}
                            className="text-[11px] font-medium text-[#7A7164] hover:text-[#B34B2D] px-2 py-1"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Minimalist Consensus Progress + Member Vote Roster */}
                    <div className="pt-2 border-t border-[#EAE2D6] space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#6D6458]">
                        <div className="flex items-center gap-2 flex-wrap">
                          {nonHostMembers.map((m) => {
                            const v = activeVoteStats.voters.find((vt) => vt.id === m.id);
                            return (
                              <span
                                key={m.id}
                                className="inline-flex items-center gap-1 text-[11px] text-[#574F45]"
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${
                                    v?.vote === "up"
                                      ? "bg-[#2F5D50]"
                                      : v?.vote === "down"
                                        ? "bg-[#B34B2D]"
                                        : "bg-[#CFC6B8]"
                                  }`}
                                />
                                {m.name.split(" ")[0]}
                              </span>
                            );
                          })}
                        </div>
                        <span className="font-medium text-[#574F45] shrink-0">
                          {activeVoteStats.up} of {activeVoteStats.totalEligible} available
                        </span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-[#E8E1D5] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#2F5D50] transition-all duration-300"
                          style={{ width: `${activeVoteStats.pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] px-3.5 py-2 flex items-center justify-between text-xs text-[#6D6458]">
                    <span>
                      {thread.post.availability
                        ? `Preferred timing: ${formatAvailability(thread.post.availability)}`
                        : "No Knowledge Date scheduled yet."}
                    </span>
                  </div>
                )}
              </div>

              {/* Message Stream */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3">
                {messages.map((msg) => {
                  if (msg.type === "system") {
                    return (
                      <div key={msg.id} className="flex justify-center my-2">
                        <span className="px-3 py-1 rounded-full bg-[#EFE9DE] text-[#5B5246] text-[11px] font-medium text-center max-w-md">
                          {msg.content}
                        </span>
                      </div>
                    );
                  }

                  const isMe = msg.sender_id === user?.id;

                  if (msg.type === "date_proposal") {
                    const meta = msg.metadata || {};
                    const linkedDate = knowledgeDates.find(
                      (kd) => Number(kd.id) === Number(meta.date_id)
                    );
                    const status = linkedDate?.status || meta.status || "proposed";
                    const voteStats = getVoteStats(linkedDate || null);

                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                      >
                        <div className="w-full max-w-sm bg-white border border-[#E6DFD3] rounded-xl overflow-hidden shadow-2xs">
                          <div
                            className={`px-4 py-2.5 border-b border-[#F2ECE2] flex items-center justify-between ${
                              status === "confirmed" ? "bg-[#F3F8F6]" : "bg-[#FAF7F2]"
                            }`}
                          >
                            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6D6458] inline-flex items-center gap-1.5">
                              <Calendar className="w-3 h-3 text-[#C85A3A]" />
                              Scheduled Date
                            </span>
                            <span
                              className={`text-[10px] font-semibold uppercase tracking-wide ${
                                status === "confirmed"
                                  ? "text-[#2F5D50]"
                                  : status === "proposed"
                                    ? "text-[#9A6715]"
                                    : "text-[#8C8275]"
                              }`}
                            >
                              {status === "proposed" ? "Voting Open" : status}
                            </span>
                          </div>

                          <div className="p-4 space-y-3">
                            <div className="space-y-1">
                              <p className="text-sm font-semibold text-[#1F1D1A]">
                                {formatAvailability(linkedDate?.scheduled_at || meta.scheduled_at)}
                              </p>
                              <p className="text-xs text-[#6D6458] flex items-center gap-1.5">
                                {(linkedDate?.format || meta.format) === "in-person" ? (
                                  <Coffee className="w-3.5 h-3.5" />
                                ) : (
                                  <Globe className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {(linkedDate?.format || meta.format) === "in-person"
                                    ? "In-Person"
                                    : "Virtual"}
                                  {(linkedDate?.place_or_link || meta.place_or_link)
                                    ? ` · ${linkedDate?.place_or_link || meta.place_or_link}`
                                    : ""}
                                </span>
                              </p>
                              {(linkedDate?.notes || meta.notes) && (
                                <p className="text-xs text-[#574F45] pt-1.5 leading-relaxed">
                                  {linkedDate?.notes || meta.notes}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center justify-between text-[11px] text-[#6D6458] pt-2 border-t border-[#F3EDE3]">
                              <span>
                                {voteStats.up} available · {voteStats.down} unavailable
                              </span>
                              {status === "proposed" && !isHost && <span>Host confirms</span>}
                            </div>

                            {status === "proposed" && !isHost && meta.date_id && (
                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleVoteDate(meta.date_id!, "up")}
                                  className={`inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                                    voteStats.myVote === "up"
                                      ? "bg-[#2F5D50] text-white border-[#2F5D50]"
                                      : "bg-[#FAF7F2] text-[#1F1D1A] border-[#DED6C8] hover:border-[#2F5D50]"
                                  }`}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  Available
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleVoteDate(meta.date_id!, "down")}
                                  className={`inline-flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold border transition-colors ${
                                    voteStats.myVote === "down"
                                      ? "bg-[#1F1D1A] text-white border-[#1F1D1A]"
                                      : "bg-[#FAF7F2] text-[#6D6458] border-[#DED6C8] hover:border-[#1F1D1A]"
                                  }`}
                                >
                                  <X className="w-3.5 h-3.5" />
                                  Unavailable
                                </button>
                              </div>
                            )}

                            {status === "proposed" && isHost && meta.date_id && (
                              <button
                                type="button"
                                onClick={() => handleRespondDate(meta.date_id!, "confirm")}
                                className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-[#2F5D50] hover:bg-[#254A40] text-white text-xs font-semibold transition-colors"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Confirm Date
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2 ${isMe ? "justify-end" : "justify-start"}`}
                    >
                      {!isMe && (
                        <Avatar
                          name={msg.sender?.name || "?"}
                          color={msg.sender?.avatar_color || "#8C8275"}
                          size="xs"
                        />
                      )}
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm ${
                          isMe
                            ? "bg-[#1F1D1A] text-[#FAF7F2] rounded-br-sm"
                            : "bg-white border border-[#E6DFD3] text-[#1F1D1A] rounded-bl-sm"
                        }`}
                      >
                        {!isMe && msg.sender?.name && (
                          <p className="text-[11px] font-semibold text-[#C85A3A] mb-0.5">
                            {msg.sender.name}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                        <p
                          className={`text-[10px] mt-1 text-right ${
                            isMe ? "text-[#A39A8E]" : "text-[#9A8F80]"
                          }`}
                        >
                          {formatShortTime(msg.created_at)}
                        </p>
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Minimalist Message Composer */}
              <form
                onSubmit={handleSendMessage}
                className="p-3 sm:p-4 border-t border-[#EDE7DC] bg-[#FFFDF9] flex items-center gap-2.5"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 px-4 py-2.5 rounded-xl border border-[#E2DAD0] bg-[#FAF7F2] text-sm focus:bg-white focus:outline-none focus:border-[#1F1D1A]/40 transition-colors"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1F1D1A] hover:bg-[#35312C] text-white text-sm font-semibold disabled:opacity-35 transition-colors"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {/* Host-Only Scheduled Date Modal */}
      {showScheduleModal && isHost && (
        <div
          onClick={() => setShowScheduleModal(false)}
          className="fixed inset-0 z-50 bg-[#1F1D1A]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FFFDF9] border border-[#E6DFD3] rounded-2xl w-full max-w-md p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#1F1D1A]">
                  Scheduled Date
                </h2>
                <p className="text-xs text-[#6D6458] mt-0.5">
                  Set the timing for {thread?.members.length} members to vote on.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="p-1.5 rounded-lg text-[#7A7164] hover:text-[#1F1D1A] hover:bg-[#F3EDE3]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleScheduleDate} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                  Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={propDate}
                  onChange={(e) => setPropDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] bg-white text-sm focus:outline-none focus:border-[#1F1D1A]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                  Format
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: "virtual", label: "Virtual Call" },
                      { value: "in-person", label: "In-Person" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPropFormat(opt.value)}
                      className={`py-2 rounded-xl border text-xs font-semibold transition-colors ${
                        propFormat === opt.value
                          ? "bg-[#1F1D1A] text-white border-[#1F1D1A]"
                          : "bg-white text-[#574F45] border-[#DED6C8]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                  {propFormat === "in-person" ? "Location" : "Meeting Link / Platform"}
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-[#8C8275] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={propPlace}
                    onChange={(e) => setPropPlace(e.target.value)}
                    placeholder={
                      propFormat === "in-person"
                        ? "e.g. Blue Tokai, Indiranagar"
                        : "e.g. https://meet.google.com/..."
                    }
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[#DED6C8] bg-white text-sm focus:outline-none focus:border-[#1F1D1A]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                  Agenda Notes (Optional)
                </label>
                <textarea
                  rows={2}
                  value={propNotes}
                  onChange={(e) => setPropNotes(e.target.value)}
                  placeholder="Short agenda or preparation note..."
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DED6C8] bg-white text-sm focus:outline-none focus:border-[#1F1D1A]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#DED6C8] text-xs font-semibold text-[#574F45]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingProp}
                  className="px-4 py-2 rounded-xl bg-[#1F1D1A] hover:bg-[#332F2A] text-white text-xs font-semibold"
                >
                  {submittingProp ? "Saving..." : "Share with Group"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
