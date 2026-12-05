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
      if (msg.type === "system" && msg.metadata?.event === "member_joined" && msg.metadata?.joined_user_id) {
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
        if (activeKd) {
          setPropFormat(activeKd.format === "in-person" ? "in-person" : "virtual");
          setPropPlace(activeKd.place_or_link || "");
          if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(activeKd.scheduled_at || "")) {
            setPropDate(activeKd.scheduled_at);
          }
          setPropNotes(activeKd.notes || "");
        } else if (data.conversation?.post) {
          const pf = data.conversation.post.format;
          setPropFormat(pf === "in-person" ? "in-person" : "virtual");
          setPropPlace(data.conversation.post.location_or_link || "");
          if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(data.conversation.post.availability || "")) {
            setPropDate(data.conversation.post.availability);
          }
          setPropNotes("");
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
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, personalizeMessage(res.message)]
      );
      loadConversations();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message");
    } finally {
      setSending(false);
    }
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
  const hostNotes = activeDate?.notes || "";
  const unseenGroupsCount = conversations.filter((c) => c.has_unseen).length;
  const isHost = thread?.role === "host";

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Messages</h1>
        <p className="text-sm text-[#6D6458] mt-0.5">
          Collaborate with your Huddle group and coordinate around the host&apos;s meeting time.
        </p>
      </div>

      {error && (
        <div className="flex items-center justify-between p-3 rounded-xl bg-[#FDF1EC] border border-[#F2C6B6] text-[#B34B2D] text-sm">
          <span>{error}</span>
          <button onClick={() => setError("")}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-[#FFFDF9] border border-[#E8E1D5] rounded-2xl overflow-hidden shadow-2xs grid grid-cols-1 md:grid-cols-12 h-[calc(100vh-195px)] min-h-[500px]">
        {/* Left Group List */}
        <aside
          className={`md:col-span-5 lg:col-span-4 border-r border-[#EFE9DE] flex flex-col min-h-0 overflow-hidden ${
            activeId ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="px-4 py-3 border-b border-[#EFE9DE] bg-[#FAF7F2]/70 flex items-center justify-between">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#7A7164]">
              Huddle Groups
            </p>
            {unseenGroupsCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#C85A3A] text-white text-[10px] font-semibold">
                {unseenGroupsCount} unseen
              </span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#F2ECE2]">
            {loadingConvos ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-16 rounded-xl bg-[#F2ECE2] animate-pulse" />
                ))}
              </div>
            ) : conversations.length === 0 ? (
              <div className="p-8 text-center">
                <MessageCircle className="w-8 h-8 text-[#C85A3A] mx-auto mb-2.5 opacity-80" />
                <p className="text-sm font-semibold text-[#1F1D1A] mb-1">No groups unlocked yet</p>
                <p className="text-xs text-[#7A7164] mb-4">
                  Once a host approves your request—or you approve peers on your Huddle—your group opens here.
                </p>
                <Link
                  to="/feed"
                  className="inline-block px-3.5 py-2 rounded-xl bg-[#1F1D1A] text-white text-xs font-semibold"
                >
                  Explore Feed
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
                    : "Just you";

                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectConversation(c.id)}
                    className={`w-full p-4 text-left transition-colors flex items-start gap-3 ${
                      isActive ? "bg-[#F5EFE5]" : "hover:bg-[#FAF7F2]"
                    }`}
                  >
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
                              ? "font-bold text-[#1F1D1A]"
                              : "font-semibold text-[#C85A3A]"
                          }`}
                        >
                          {c.post.title}
                        </p>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {c.has_unseen && (
                            <span
                              title="Unseen messages"
                              className="w-2 h-2 rounded-full bg-[#C85A3A]"
                            />
                          )}
                          <span className="text-[11px] text-[#8C8275]">
                            {formatRelativeDate(c.last_message_at)}
                          </span>
                        </div>
                      </div>

                      <p className="text-xs font-medium text-[#3E3831] truncate mt-0.5">
                        {memberNames}
                      </p>

                      <p
                        className={`text-xs truncate mt-1 ${
                          c.has_unseen ? "text-[#1F1D1A] font-medium" : "text-[#6D6458]"
                        }`}
                      >
                        {c.last_message_sender_name
                          ? `${c.last_message_sender_name.split(" ")[0]}: ${c.last_message}`
                          : c.last_message || "No new messages yet"}
                      </p>

                      {(dStatus === "confirmed" || dStatus === "proposed" || c.post.availability) && (
                        <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-[#EBF3F1] text-[#2F5D50] text-[10px] font-semibold max-w-full truncate">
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

        {/* Right Active Group Thread */}
        <section
          className={`md:col-span-7 lg:col-span-8 flex flex-col min-h-0 overflow-hidden ${
            activeId ? "flex" : "hidden md:flex"
          }`}
        >
          {!activeId || !thread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <Coffee className="w-10 h-10 text-[#C85A3A] mb-3 opacity-80" />
              <h3 className="font-display text-xl font-semibold mb-1">
                {loadingThread ? "Loading group chat..." : "Select a Huddle group"}
              </h3>
              <p className="text-sm text-[#7A7164] max-w-sm">
                Choose a conversation on the left to chat with your Huddle group and view the host&apos;s meeting time.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="p-4 border-b border-[#EFE9DE] bg-[#FFFDF9] space-y-3 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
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
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-display text-base sm:text-lg font-semibold text-[#1F1D1A] truncate">
                          {thread.post.title}
                        </h2>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#F3EDE3] text-[10px] font-semibold uppercase tracking-wide text-[#6D6458] whitespace-nowrap shrink-0">
                          <Users className="w-3 h-3" />
                          {thread.members.length}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap mt-1.5">
                        {thread.members.map((m) => (
                          <Link
                            key={m.id}
                            to={`/profile/${m.id}`}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#FAF7F2] border border-[#EAE2D6] hover:border-[#1F1D1A]/40 text-xs text-[#3E3831] transition-colors"
                          >
                            <Avatar
                              name={m.name}
                              color={m.avatar_color}
                              size="xs"
                              className="!w-5 !h-5 !text-[10px]"
                            />
                            <span className="font-medium">{m.name.split(" ")[0]}</span>
                            {m.role === "host" && (
                              <span className="text-[10px] text-[#C85A3A] font-semibold">Host</span>
                            )}
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>

                  {isHost && (
                    <button
                      type="button"
                      onClick={() => setShowScheduleModal(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#1F1D1A] hover:bg-[#332F2A] text-white text-xs font-semibold transition-colors shrink-0 whitespace-nowrap"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{hostTimeValue ? "Edit Host Time" : "Set Host Time"}</span>
                    </button>
                  )}
                </div>

                {/* Host Time Bar */}
                <div className="px-3.5 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] flex flex-wrap items-center justify-between gap-3">
                  {hostTimeValue ? (
                    <div className="flex flex-wrap items-center gap-2 text-xs min-w-0">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide bg-[#EBF3F1] text-[#2F5D50] inline-flex items-center gap-1">
                        <CalendarCheck className="w-3 h-3" />
                        Host Time
                      </span>
                      <span className="font-semibold text-[#1F1D1A] inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-[#7A7164]" />
                        {formatAvailability(hostTimeValue)}
                      </span>
                      <span className="text-[#6D6458] inline-flex items-center gap-1">
                        ·{" "}
                        {hostFormat === "in-person" ? (
                          <Coffee className="w-3 h-3 text-[#7A7164]" />
                        ) : (
                          <Globe className="w-3 h-3 text-[#7A7164]" />
                        )}
                        {hostFormat === "in-person" ? "In-Person" : "Virtual"}
                      </span>
                      {hostPlaceOrLink && (
                        <span className="text-[#6D6458] truncate max-w-[240px]">
                          · {hostPlaceOrLink}
                        </span>
                      )}
                      {hostNotes && (
                        <span className="text-[#7A7164] truncate max-w-[260px]" title={hostNotes}>
                          · {hostNotes}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-[#6D6458]">
                      Host hasn&apos;t set a meeting time yet.
                    </span>
                  )}
                </div>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#FAF7F2]/40">
                {messages
                  .filter((msg) => msg.type !== "date_proposal")
                  .map((msg) => {
                  if (msg.type === "system") {
                    return (
                      <div key={msg.id} className="flex justify-center my-2">
                        <span className="px-3.5 py-1 rounded-full bg-[#EFE9DE] text-[#5B5246] text-xs text-center max-w-md">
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
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm shadow-2xs ${
                          isMe
                            ? "bg-[#1F1D1A] text-[#FAF7F2] rounded-br-sm"
                            : "bg-white border border-[#E8E1D5] text-[#1F1D1A] rounded-bl-sm"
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

              {/* Message Composer */}
              <form
                onSubmit={handleSendMessage}
                className="p-3 sm:p-4 border-t border-[#EFE9DE] bg-[#FFFDF9] flex items-center gap-2.5"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Message the group..."
                  className="flex-1 px-4 py-2.5 rounded-xl border border-[#DED6C8] bg-[#FAF7F2] text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#1F1D1A] hover:bg-[#35312C] text-white text-sm font-semibold disabled:opacity-40 transition-colors"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </>
          )}
        </section>
      </div>

      {/* Host-Only Schedule Date Modal */}
      {showScheduleModal && isHost && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFDF9] border border-[#E8E1D5] rounded-2xl w-full max-w-md p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-semibold">Host Time</h2>
                <p className="text-xs text-[#6D6458]">
                  Set the meeting time for this Huddle group ({thread?.members.length} members).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowScheduleModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#F3EDE3]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleScheduleDate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                  Date &amp; Time
                </label>
                <input
                  type="datetime-local"
                  required
                  value={propDate}
                  onChange={(e) => setPropDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                  Format
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { value: "virtual", label: "Virtual Call" },
                      { value: "in-person", label: "In-Person Coffee" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setPropFormat(opt.value)}
                      className={`py-2 rounded-xl border text-xs font-semibold ${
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
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                  {propFormat === "in-person" ? "Cafe / Spot" : "Video Link / Platform"}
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
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[#DED6C8] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                  Quick Agenda / Notes (optional)
                </label>
                <textarea
                  rows={2}
                  value={propNotes}
                  onChange={(e) => setPropNotes(e.target.value)}
                  placeholder="e.g. 45 min coffee chat — let's bring a notebook!"
                  className="w-full px-3.5 py-2 rounded-xl border border-[#DED6C8] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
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
                  {submittingProp ? "Saving..." : "Save Meeting Time"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
