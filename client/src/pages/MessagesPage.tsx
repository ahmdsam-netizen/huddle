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
  X,
  Users,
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

function MeetingMetaRows({
  format,
  placeOrLink,
}: {
  format: "in-person" | "virtual";
  placeOrLink: string;
}) {
  return (
    <>
      <div className="flex items-start gap-2.5">
        {format === "in-person" ? (
          <Coffee className="w-4 h-4 text-[#B34B2D] dark:text-[#E89275] mt-0.5 shrink-0" />
        ) : (
          <Globe className="w-4 h-4 text-[#2F5D50] dark:text-[#7EC4B0] mt-0.5 shrink-0" />
        )}
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E]">
            Mode
          </p>
          <p className="font-medium text-[#1F1D1A] dark:text-[#F5EFE6]">
            {format === "in-person" ? "In-Person" : "Virtual"}
          </p>
        </div>
      </div>

      <div className="flex items-start gap-2.5">
        <MapPin className="w-4 h-4 text-[#7A7164] dark:text-[#A59B8E] mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E]">
            {format === "in-person" ? "Location" : "Platform / Meetup Link"}
          </p>
          <p className="font-medium text-[#1F1D1A] dark:text-[#F5EFE6] break-all">
            {placeOrLink || "Not specified"}
          </p>
        </div>
      </div>
    </>
  );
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
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [propDate, setPropDate] = useState(getDefaultDateTimeInput);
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
        setMessages((data.messages || []).filter((m) => m.type !== "date_proposal").map(personalizeMessage));
        setKnowledgeDates(data.knowledge_dates || []);
        const activeKd = (data.knowledge_dates || []).find(
          (d) => d.status === "confirmed" || d.status === "proposed"
        );
        const initialDate = activeKd?.scheduled_at || data.conversation?.post?.availability || "";
        if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(initialDate)) {
          setPropDate(initialDate);
        } else {
          setPropDate(getDefaultDateTimeInput());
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
      if (rawMsg.type === "date_proposal") return;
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
        }),
      });
      setShowScheduleModal(false);
      await loadThread(activeId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save meeting time");
    } finally {
      setSubmittingProp(false);
    }
  };

  const activeDate =
    knowledgeDates.find((d) => d.status === "confirmed" || d.status === "proposed") || null;
  const hostTimeValue = activeDate?.scheduled_at || thread?.post.availability || "";
  const hostFormat =
    activeDate?.format || (thread?.post.format === "in-person" ? "in-person" : "virtual");
  const hostPlaceOrLink = activeDate?.place_or_link || thread?.post.location_or_link || "";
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
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Messages</h1>
        <p className="text-sm text-[#6D6458] dark:text-[#A59B8E] mt-0.5">
          Collaborate with your Huddle group and coordinate around the host&apos;s meeting time.
        </p>
      </div>

      {error && (
        <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#FDF1EC] dark:bg-[#3A231C] border border-[#F2C6B6] dark:border-[#5C3529] text-[#B34B2D] dark:text-[#F2A88F] text-xs font-medium">
          <span>{error}</span>
          <button onClick={() => setError("")} className="p-0.5">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E6DFD3] dark:border-[#312B25] rounded-2xl overflow-hidden shadow-2xs grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-190px)] min-h-[520px]">
        {/* Left Conversation Rail */}
        <aside
          className={`md:col-span-5 lg:col-span-4 border-r border-[#EDE7DC] dark:border-[#2C2722] flex flex-col min-h-0 overflow-hidden bg-[#FFFDF9] dark:bg-[#1C1916] ${
            activeId ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="px-5 py-3.5 border-b border-[#EDE7DC] dark:border-[#2C2722] flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7A7164] dark:text-[#A59B8E]">
              Huddle Groups
            </p>
            {unseenGroupsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#C85A3A] text-white text-[10px] font-semibold">
                {unseenGroupsCount} unseen
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#F3EDE3] dark:divide-[#2C2722]">
            {loadingConvos ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-16 rounded-xl bg-[#F2ECE2] dark:bg-[#2B2621] animate-pulse" />
                ))}
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center">
                <MessageCircle className="w-7 h-7 text-[#9A8F80] dark:text-[#8F8578] mx-auto mb-2.5" />
                <p className="text-sm font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] mb-1">No active groups</p>
                <p className="text-xs text-[#7A7164] dark:text-[#A59B8E] mb-4 leading-relaxed">
                  Join a Huddle from the feed or approve a member request to start a conversation.
                </p>
                <Link
                  to="/feed"
                  className="inline-block px-3.5 py-2 rounded-xl bg-[#1F1D1A] dark:bg-[#F5EFE6] text-white dark:text-[#181512] text-xs font-semibold"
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
                      isActive ? "bg-[#F6F1E9] dark:bg-[#26221E]" : "hover:bg-[#FAF7F2] dark:hover:bg-[#211E1A]"
                    }`}
                  >
                    {isActive && (
                      <span className="absolute left-0 top-3 bottom-3 w-[3px] rounded-r-full bg-[#1F1D1A] dark:bg-[#E89275]" />
                    )}

                    <div className="flex -space-x-2 shrink-0 pt-0.5">
                      {c.members.slice(0, 3).map((m) => (
                        <Avatar
                          key={m.id}
                          name={m.name}
                          color={m.avatar_color}
                          size="sm"
                          className="ring-2 ring-[#FFFDF9] dark:ring-[#1C1916]"
                        />
                      ))}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className={`text-xs truncate ${
                            c.has_unseen
                              ? "font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]"
                              : "font-medium text-[#574F45] dark:text-[#C7BEB0]"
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
                          <span className="text-[11px] text-[#9A8F80] dark:text-[#8F8578]">
                            {formatRelativeDate(c.last_message_at)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-0.5">
                        <p className="text-xs font-medium text-[#1F1D1A] dark:text-[#F5EFE6] truncate">
                          {memberNames}
                        </p>
                        {dStatus === "confirmed" && (
                          <span className="text-[10px] font-semibold text-[#2F5D50] dark:text-[#7EC4B0] shrink-0">
                            Confirmed
                          </span>
                        )}
                        {dStatus === "proposed" && (
                          <span className="text-[10px] font-semibold text-[#9A6715] dark:text-[#F0C06D] shrink-0">
                            Voting
                          </span>
                        )}
                      </div>

                      <p
                        className={`text-xs truncate mt-1 ${
                          c.has_unseen ? "text-[#1F1D1A] dark:text-[#F5EFE6] font-medium" : "text-[#7A7164] dark:text-[#A59B8E]"
                        }`}
                      >
                        {c.last_message_sender_name
                          ? `${c.last_message_sender_name.split(" ")[0]}: ${c.last_message}`
                          : c.last_message || "No messages yet"}
                      </p>

                      {(dStatus === "confirmed" || dStatus === "proposed" || c.post.availability) && (
                        <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-[#EBF3F1] dark:bg-[#1B2E29] text-[#2F5D50] dark:text-[#82C9B4] text-[10px] font-semibold max-w-full truncate">
                          <CalendarCheck className="w-3 h-3 shrink-0" />
                          <span className="truncate">
                            {formatAvailability(c.active_date?.scheduled_at || c.post.availability) ||
                              "Meeting Set"}
                          </span>
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Thread Workspace */}
        <section
          className={`md:col-span-7 lg:col-span-8 flex flex-col min-h-0 overflow-hidden bg-[#FCF9F4] dark:bg-[#181512] ${
            activeId ? "flex" : "hidden md:flex"
          }`}
        >
          {!activeId || !thread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-11 h-11 rounded-2xl bg-[#F3EDE3] dark:bg-[#26221E] flex items-center justify-center mb-3 text-[#7A7164] dark:text-[#A59B8E]">
                <Coffee className="w-5 h-5" />
              </div>
              <h3 className="font-display text-xl font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] mb-1">
                {loadingThread ? "Loading conversation..." : "Select a Huddle"}
              </h3>
              <p className="text-sm text-[#7A7164] dark:text-[#A59B8E] max-w-sm">
                Choose a conversation on the left to chat with your Huddle group and view the host&apos;s meeting time.
              </p>
            </div>
          ) : (
            <>
              {/* Minimalist Thread Header */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-[#EDE7DC] dark:border-[#2C2722] bg-[#FFFDF9] dark:bg-[#1C1916] space-y-3 shrink-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveId(null);
                        setSearchParams({});
                      }}
                      className="md:hidden p-1.5 rounded-lg hover:bg-[#F3EDE3] dark:hover:bg-[#26221E] shrink-0"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-display text-base sm:text-lg font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] truncate">
                          {thread.post.title}
                        </h2>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3EDE3] dark:bg-[#26221E] text-[10px] font-semibold uppercase tracking-wide text-[#6D6458] dark:text-[#A59B8E] whitespace-nowrap shrink-0">
                          <Users className="w-3 h-3" />
                          {thread.members.length}/{thread.post.max_members || 6}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap mt-1.5">
                        {thread.members.map((m) => (
                          <Link
                            key={m.id}
                            to={`/profile/${m.id}`}
                            className="inline-flex items-center gap-1.5 text-xs text-[#574F45] dark:text-[#C7BEB0] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6] transition-colors"
                          >
                            <Avatar
                              name={m.name}
                              color={m.avatar_color}
                              size="xs"
                              className="!w-4 !h-4 !text-[9px]"
                            />
                            <span className="font-medium">{m.name.split(" ")[0]}</span>
                            {m.role === "host" && (
                              <span className="text-[10px] text-[#C85A3A] dark:text-[#E89275] font-semibold">
                                · Host
                              </span>
                            )}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>

                  {isHost ? (
                    <button
                      type="button"
                      onClick={() => openScheduleEditor(activeDate)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] hover:border-[#1F1D1A] dark:hover:border-[#F5EFE6] text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] transition-colors shrink-0"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{hostTimeValue ? "Edit Host Time" : "Set Host Time"}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowDetailsModal(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F3EDE3] dark:bg-[#26221E] hover:bg-[#E7DFD1] dark:hover:bg-[#302A24] text-[#1F1D1A] dark:text-[#F5EFE6] text-xs font-semibold transition-colors shrink-0 whitespace-nowrap"
                    >
                      <Calendar className="w-3.5 h-3.5 text-[#C85A3A] dark:text-[#E89275]" />
                      <span>Host Time</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#FAF7F2]/40 dark:bg-[#141210]/60">
                {messages
                  .filter((msg) => msg.type !== "date_proposal")
                  .map((msg) => {
                  if (msg.type === "system") {
                    return (
                      <div key={msg.id} className="flex justify-center my-2">
                        <span className="px-3 py-1 rounded-full bg-[#EFE9DE] dark:bg-[#26221E] text-[#5B5246] dark:text-[#C7BEB0] text-[11px] font-medium text-center max-w-md">
                          {msg.content}
                        </span>
                      </div>
                    );
                  }

                  const isMe = msg.sender_id === user?.id;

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
                            ? "bg-[#1F1D1A] text-[#FAF7F2] dark:bg-[#C85A3A] dark:text-white rounded-br-sm"
                            : "bg-white dark:bg-[#24201C] border border-[#E6DFD3] dark:border-[#312B25] text-[#1F1D1A] dark:text-[#F5EFE6] rounded-bl-sm"
                        }`}
                      >
                        {!isMe && msg.sender?.name && (
                          <p className="text-[11px] font-semibold text-[#C85A3A] dark:text-[#E89275] mb-0.5">
                            {msg.sender.name}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>
                        <p
                          className={`text-[10px] mt-1 text-right ${
                            isMe ? "text-[#A39A8E] dark:text-white/75" : "text-[#9A8F80] dark:text-[#8F8578]"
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
                className="p-3 sm:p-4 border-t border-[#EDE7DC] dark:border-[#2C2722] bg-[#FFFDF9] dark:bg-[#1C1916] flex items-center gap-2.5"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message..."
                  className="flex-1 px-4 py-2.5 rounded-xl border border-[#E2DAD0] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:bg-white dark:focus:bg-[#181512] focus:outline-none focus:border-[#1F1D1A]/40 dark:focus:border-[#E89275]/50 transition-colors"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1F1D1A] hover:bg-[#35312C] dark:bg-[#F5EFE6] dark:hover:bg-[#E7DFD2] text-white dark:text-[#181512] text-sm font-semibold disabled:opacity-35 transition-colors"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {/* Host-Only Edit Date & Time Modal */}
      {showScheduleModal && isHost && (
        <div
          onClick={() => setShowScheduleModal(false)}
          className="fixed inset-0 z-50 bg-[#1F1D1A]/35 dark:bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E6DFD3] dark:border-[#312B25] rounded-2xl w-full max-w-md p-6 shadow-xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-semibold">Edit Host Time</h2>
                <p className="text-xs text-[#6D6458] dark:text-[#A59B8E]">
                  Update the meeting date and time for this Huddle group ({thread?.members.length} members).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="p-1.5 rounded-lg text-[#7A7164] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6] hover:bg-[#F3EDE3] dark:hover:bg-[#26221E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleScheduleDate} className="space-y-4">
              <div className="space-y-3 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] p-4 text-sm">
                <MeetingMetaRows format={hostFormat} placeOrLink={hostPlaceOrLink} />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                  Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={propDate}
                  onChange={(e) => setPropDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] text-sm focus:outline-none focus:border-[#1F1D1A] dark:focus:border-[#E89275]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowScheduleModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] text-xs font-semibold text-[#574F45] dark:text-[#C7BEB0]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingProp}
                  className="px-4 py-2 rounded-xl bg-[#1F1D1A] hover:bg-[#332F2A] dark:bg-[#F5EFE6] dark:hover:bg-[#E7DFD2] text-white dark:text-[#181512] text-xs font-semibold"
                >
                  {submittingProp ? "Saving..." : "Save Meeting Time"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Member Meeting Details Modal */}
      {showDetailsModal && !isHost && (
        <div className="fixed inset-0 z-50 bg-black/40 dark:bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl w-full max-w-md p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-semibold">Host Time &amp; Details</h2>
                <p className="text-xs text-[#6D6458] dark:text-[#A59B8E]">
                  Meeting details set by the Huddle host.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDetailsModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#F3EDE3] dark:hover:bg-[#26221E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] p-4 text-sm">
              <div className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#7A7164] dark:text-[#A59B8E] mt-0.5 shrink-0" />
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E]">
                    Date &amp; Time
                  </p>
                  <p className="font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
                    {hostTimeValue ? formatAvailability(hostTimeValue) : "Not set yet"}
                  </p>
                </div>
              </div>

              <MeetingMetaRows format={hostFormat} placeOrLink={hostPlaceOrLink} />
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setShowDetailsModal(false)}
                className="px-4 py-2 rounded-xl bg-[#1F1D1A] hover:bg-[#332F2A] dark:bg-[#F5EFE6] dark:hover:bg-[#E7DFD2] text-white dark:text-[#181512] text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
