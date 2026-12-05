import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Send,
  CalendarPlus,
  CalendarCheck,
  CalendarX,
  Clock,
  MapPin,
  Globe,
  Coffee,
  ArrowLeft,
  MessageCircle,
  Check,
  X,
} from "lucide-react";
import { apiFetch, formatDateTime, formatRelativeDate, formatShortTime } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";

function getDefaultDateTimeInput() {
  const d = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
  d.setHours(11, 0, 0, 0);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export default function MessagesPage() {
  const { user, socket, refreshBadges } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramConvoId = searchParams.get("conversationId");

  const [conversations, setConversations] = useState([]);
  const [loadingConvos, setLoadingConvos] = useState(true);
  const [activeId, setActiveId] = useState(paramConvoId ? Number(paramConvoId) : null);

  const [thread, setThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [knowledgeDates, setKnowledgeDates] = useState([]);
  const [loadingThread, setLoadingThread] = useState(false);

  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);

  // Proposal Modal
  const [showProposalModal, setShowProposalModal] = useState(false);
  const [propDate, setPropDate] = useState(getDefaultDateTimeInput);
  const [propFormat, setPropFormat] = useState("virtual");
  const [propPlace, setPropPlace] = useState("");
  const [propNotes, setPropNotes] = useState("");
  const [submittingProp, setSubmittingProp] = useState(false);
  const [error, setError] = useState("");

  const messagesEndRef = useRef(null);

  const loadConversations = useCallback(async () => {
    try {
      const data = await apiFetch("/conversations");
      const list = data.conversations || [];
      setConversations(list);
      return list;
    } catch (err) {
      setError(err.message);
      return [];
    } finally {
      setLoadingConvos(false);
    }
  }, []);

  const loadThread = useCallback(async (convoId) => {
    if (!convoId) {
      setThread(null);
      setMessages([]);
      setKnowledgeDates([]);
      return;
    }
    setLoadingThread(true);
    try {
      const data = await apiFetch(`/conversations/${convoId}/messages`);
      setThread(data.conversation);
      setMessages(data.messages || []);
      setKnowledgeDates(data.knowledge_dates || []);
      // Prefill proposal modal format/location from post defaults
      if (data.conversation?.post) {
        const pf = data.conversation.post.format;
        setPropFormat(pf === "in-person" ? "in-person" : "virtual");
        setPropPlace(data.conversation.post.location_or_link || "");
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingThread(false);
    }
  }, []);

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

  // Auto-scroll on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  // Socket.io room & live listeners
  useEffect(() => {
    if (!socket) return;

    if (activeId) {
      socket.emit("conversation:join", activeId);
    }

    const onNewMessage = (msg) => {
      if (Number(msg.conversation_id) === Number(activeId)) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg];
        });
      }
      loadConversations();
    };

    const onDateUpdated = ({ conversation_id }) => {
      if (Number(conversation_id) === Number(activeId)) {
        loadThread(activeId);
      }
      loadConversations();
    };

    const onNotification = () => {
      loadConversations();
    };

    socket.on("message:new", onNewMessage);
    socket.on("date:updated", onDateUpdated);
    socket.on("notification:message", onNotification);
    socket.on("conversation:created", onNotification);

    return () => {
      if (activeId) {
        socket.emit("conversation:leave", activeId);
      }
      socket.off("message:new", onNewMessage);
      socket.off("date:updated", onDateUpdated);
      socket.off("notification:message", onNotification);
      socket.off("conversation:created", onNotification);
    };
  }, [socket, activeId, loadConversations, loadThread]);

  const selectConversation = (id) => {
    setActiveId(id);
    setSearchParams({ conversationId: String(id) });
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!draft.trim() || !activeId) return;
    setSending(true);
    setError("");
    try {
      const res = await apiFetch(`/conversations/${activeId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content: draft }),
      });
      setDraft("");
      setMessages((prev) =>
        prev.some((m) => m.id === res.message.id) ? prev : [...prev, res.message]
      );
      loadConversations();
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  };

  const handleProposeDate = async (e) => {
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
      setShowProposalModal(false);
      setPropNotes("");
      await loadThread(activeId);
      await loadConversations();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingProp(false);
    }
  };

  const handleRespondDate = async (dateId, action, openNewModalAfter = false) => {
    if (!activeId) return;
    setError("");
    try {
      await apiFetch(`/conversations/${activeId}/date-proposal/${dateId}`, {
        method: "PATCH",
        body: JSON.stringify({ action }),
      });
      await loadThread(activeId);
      await loadConversations();
      await refreshBadges();
      if (openNewModalAfter) {
        setShowProposalModal(true);
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const confirmedDate = knowledgeDates.find((d) => d.status === "confirmed");
  const pendingDate = knowledgeDates.find((d) => d.status === "proposed");

  return (
    <div className="space-y-4">
      <div>
        <h1 className="font-display text-3xl font-semibold tracking-tight">Messages</h1>
        <p className="text-sm text-[#6D6458] mt-0.5">
          Unlocked conversations with approved partners — chat and lock in your Knowledge Date.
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
        {/* Left Conversation List */}
        <aside
          className={`md:col-span-5 lg:col-span-4 border-r border-[#EFE9DE] flex flex-col min-h-0 overflow-hidden ${
            activeId ? "hidden md:flex" : "flex"
          }`}
        >
          <div className="px-4 py-3 border-b border-[#EFE9DE] bg-[#FAF7F2]/70">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#7A7164]">
              Unlocked Chats ({conversations.length})
            </p>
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
                <p className="text-sm font-semibold text-[#1F1D1A] mb-1">No chats unlocked yet</p>
                <p className="text-xs text-[#7A7164] mb-4">
                  Once a host approves your “Count Me In” request—or you approve someone on your post—your chat opens here.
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
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => selectConversation(c.id)}
                    className={`w-full p-4 text-left transition-colors flex items-start gap-3 ${
                      isActive ? "bg-[#F5EFE5]" : "hover:bg-[#FAF7F2]"
                    }`}
                  >
                    <Avatar name={c.partner.name} color={c.partner.avatar_color} size="md" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-[#1F1D1A] truncate">
                          {c.partner.name}
                        </p>
                        <span className="text-[11px] text-[#8C8275] shrink-0">
                          {formatRelativeDate(c.last_message_at)}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-[#C85A3A] truncate mt-0.5">
                        {c.post.title}
                      </p>
                      <p className="text-xs text-[#6D6458] truncate mt-1">
                        {c.last_message || "Start chatting"}
                      </p>
                      {dStatus === "confirmed" && (
                        <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-[#EBF3F1] text-[#2F5D50] text-[10px] font-semibold">
                          <CalendarCheck className="w-3 h-3" />
                          Date Confirmed
                        </span>
                      )}
                      {dStatus === "proposed" && (
                        <span className="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-full bg-[#FEF6E6] text-[#9A6715] text-[10px] font-semibold">
                          <Clock className="w-3 h-3" />
                          Date Proposed
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Active Thread */}
        <section
          className={`md:col-span-7 lg:col-span-8 flex flex-col min-h-0 overflow-hidden ${
            activeId ? "flex" : "hidden md:flex"
          }`}
        >
          {!activeId || !thread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <Coffee className="w-10 h-10 text-[#C85A3A] mb-3 opacity-80" />
              <h3 className="font-display text-xl font-semibold mb-1">
                {loadingThread ? "Loading conversation..." : "Pick a conversation"}
              </h3>
              <p className="text-sm text-[#7A7164] max-w-sm">
                Select an unlocked chat on the left to talk about the topic and agree on a Knowledge Date.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div className="p-4 border-b border-[#EFE9DE] bg-[#FFFDF9] space-y-2.5 shrink-0">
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
                    <Link to={`/profile/${thread.partner.id}`} className="shrink-0">
                      <Avatar
                        name={thread.partner.name}
                        color={thread.partner.avatar_color}
                        size="md"
                      />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Link
                          to={`/profile/${thread.partner.id}`}
                          className="text-sm font-semibold text-[#1F1D1A] hover:text-[#C85A3A] whitespace-nowrap"
                        >
                          {thread.partner.name}
                        </Link>
                        <span className="px-2 py-0.5 rounded-full bg-[#F3EDE3] text-[10px] font-semibold uppercase tracking-wide text-[#6D6458] whitespace-nowrap shrink-0">
                          {thread.role === "host" ? "You're Hosting" : "Guest"}
                        </span>
                      </div>
                      <p className="text-xs text-[#6D6458] truncate">
                        {thread.partner.headline || "Huddle Member"}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setShowProposalModal(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#C85A3A] hover:bg-[#B24D30] text-white text-xs font-semibold shadow-xs transition-colors shrink-0 whitespace-nowrap"
                  >
                    <CalendarPlus className="w-4 h-4" />
                    <span>{confirmedDate ? "Reschedule Date" : "Plan Date"}</span>
                  </button>
                </div>

                {/* Topic & Active Knowledge Date Banner */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] text-xs">
                  <div className="min-w-0">
                    <span className="text-[#8C8275] font-medium">Topic: </span>
                    <span className="font-semibold text-[#1F1D1A]">{thread.post.title}</span>
                  </div>
                  {confirmedDate ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EBF3F1] text-[#2F5D50] font-semibold shrink-0">
                      <CalendarCheck className="w-3.5 h-3.5" />
                      Confirmed: {formatDateTime(confirmedDate.scheduled_at)}
                    </span>
                  ) : pendingDate ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FEF6E6] text-[#9A6715] font-semibold shrink-0">
                      <Clock className="w-3.5 h-3.5" />
                      Proposed: {formatDateTime(pendingDate.scheduled_at)}
                    </span>
                  ) : (
                    <span className="text-[#8C8275] shrink-0">No Knowledge Date set yet</span>
                  )}
                </div>
              </div>

              {/* Message Feed */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#FAF7F2]/40">
                {messages.map((msg) => {
                  if (msg.type === "system") {
                    return (
                      <div key={msg.id} className="flex justify-center my-2">
                        <span className="px-3.5 py-1.5 rounded-full bg-[#EFE9DE] text-[#5B5246] text-xs text-center max-w-md">
                          {msg.content}
                        </span>
                      </div>
                    );
                  }

                  const isMe = msg.sender_id === user?.id;

                  if (msg.type === "date_proposal") {
                    const meta = msg.metadata || {};
                    const status = meta.status || "proposed";
                    const canRespond = status === "proposed" && !isMe;

                    return (
                      <div
                        key={msg.id}
                        className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                      >
                        <div className="w-full max-w-sm bg-white border border-[#DED6C8] rounded-2xl p-4 shadow-xs space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#C85A3A]">
                              <CalendarPlus className="w-3.5 h-3.5" />
                              Knowledge Date Proposal
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                                status === "confirmed"
                                  ? "bg-[#EBF3F1] text-[#2F5D50]"
                                  : status === "proposed"
                                    ? "bg-[#FEF6E6] text-[#9A6715]"
                                    : "bg-[#F3EDE3] text-[#7A7164]"
                              }`}
                            >
                              {status}
                            </span>
                          </div>

                          <div className="space-y-1.5 text-sm">
                            <p className="font-semibold text-[#1F1D1A] flex items-center gap-2">
                              <Clock className="w-4 h-4 text-[#7A7164]" />
                              {formatDateTime(meta.scheduled_at)}
                            </p>
                            <p className="text-xs text-[#574F45] flex items-center gap-2">
                              {meta.format === "in-person" ? (
                                <Coffee className="w-3.5 h-3.5 text-[#7A7164]" />
                              ) : (
                                <Globe className="w-3.5 h-3.5 text-[#7A7164]" />
                              )}
                              <span>
                                {meta.format === "in-person" ? "In-Person" : "Virtual"}
                                {meta.place_or_link ? ` · ${meta.place_or_link}` : ""}
                              </span>
                            </p>
                            {meta.notes && (
                              <p className="text-xs text-[#574F45] bg-[#FAF7F2] rounded-lg p-2.5 border border-[#EFE9DE] mt-2">
                                {meta.notes}
                              </p>
                            )}
                          </div>

                          {canRespond && (
                            <div className="flex gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => handleRespondDate(meta.date_id, "confirm")}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-[#2F5D50] hover:bg-[#254A40] text-white text-xs font-semibold transition-colors"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Agree & Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRespondDate(meta.date_id, "decline", true)}
                                className="inline-flex items-center justify-center gap-1 py-2 px-3 rounded-xl border border-[#DED6C8] text-xs font-semibold text-[#574F45] hover:bg-[#FAF7F2]"
                              >
                                Suggest Another
                              </button>
                            </div>
                          )}

                          {status === "proposed" && isMe && (
                            <p className="text-[11px] text-[#8C8275] italic">
                              Waiting for {thread.partner.name.split(" ")[0]} to agree...
                            </p>
                          )}

                          {status === "confirmed" && (
                            <div className="flex items-center justify-between pt-1 border-t border-[#F2ECE2]">
                              <span className="text-[11px] font-semibold text-[#2F5D50] flex items-center gap-1">
                                <CalendarCheck className="w-3.5 h-3.5" />
                                Locked in!
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRespondDate(meta.date_id, "cancel")}
                                className="text-[11px] text-[#8C8275] hover:text-[#B34B2D] inline-flex items-center gap-1"
                              >
                                <CalendarX className="w-3 h-3" /> Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                    >
                      <div
                        className={`max-w-[78%] rounded-2xl px-4 py-2.5 text-sm shadow-2xs ${
                          isMe
                            ? "bg-[#1F1D1A] text-[#FAF7F2] rounded-br-sm"
                            : "bg-white border border-[#E8E1D5] text-[#1F1D1A] rounded-bl-sm"
                        }`}
                      >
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
                  placeholder={`Message ${thread.partner.name.split(" ")[0]}...`}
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

      {/* Knowledge Date Proposal Modal */}
      {showProposalModal && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-[#FFFDF9] border border-[#E8E1D5] rounded-2xl w-full max-w-md p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-2xl font-semibold">Plan Knowledge Date</h2>
                <p className="text-xs text-[#6D6458]">
                  Propose a time and place with {thread?.partner?.name}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowProposalModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#F3EDE3]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleProposeDate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                  Date & Time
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
                  {[
                    { value: "virtual", label: "Virtual Call" },
                    { value: "in-person", label: "In-Person Coffee" },
                  ].map((opt) => (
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
                  onClick={() => setShowProposalModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#DED6C8] text-xs font-semibold text-[#574F45]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingProp}
                  className="px-4 py-2 rounded-xl bg-[#C85A3A] hover:bg-[#B24D30] text-white text-xs font-semibold"
                >
                  {submittingProp ? "Sending..." : "Send Proposal to Chat"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
