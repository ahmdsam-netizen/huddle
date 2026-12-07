import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Check,
  X,
  MessageCircle,
  CalendarCheck,
  Trash2,
  Lock,
  Unlock,
  Clock,
  PlusCircle,
  Sparkles,
  Users,
} from "lucide-react";
import { apiFetch, formatDateTime, formatRelativeDate } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";
import FormatBadge from "../components/FormatBadge";
import InteractionBadge from "../components/InteractionBadge";
import ProfileHoverCard from "../components/ProfileHoverCard";
import type { MyPost, OutgoingRequest } from "../types";

export default function MyPostsPage() {
  const { socket, refreshBadges } = useAuth();
  const navigate = useNavigate();

  const [tab, setTab] = useState<"hosting" | "outgoing">("hosting");
  const [myPosts, setMyPosts] = useState<MyPost[]>([]);
  const [outgoing, setOutgoing] = useState<OutgoingRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [expandedPosts, setExpandedPosts] = useState<Record<number, boolean>>({});
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(
    null
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [mineRes, outRes] = await Promise.all([
        apiFetch<{ posts: MyPost[] }>("/posts/mine"),
        apiFetch<{ requests: OutgoingRequest[] }>("/requests/outgoing"),
      ]);
      setMyPosts(mineRes.posts || []);
      setOutgoing(outRes.requests || []);
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load data",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!socket) return;
    const refresh = () => loadData();
    socket.on("request:created", refresh);
    socket.on("request:updated", refresh);
    socket.on("date:updated", refresh);
    return () => {
      socket.off("request:created", refresh);
      socket.off("request:updated", refresh);
      socket.off("date:updated", refresh);
    };
  }, [socket, loadData]);

  const handleRespond = async (requestId: number, action: "approve" | "pass") => {
    setBusyKey(`req-${requestId}`);
    try {
      const res = await apiFetch<{ conversation_id: number | null }>(
        `/requests/${requestId}/respond`,
        {
          method: "PATCH",
          body: JSON.stringify({ action }),
        }
      );
      await loadData();
      await refreshBadges();
      if (action === "approve" && res.conversation_id) {
        navigate(`/messages?conversationId=${res.conversation_id}`);
      }
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Action failed",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePostStatus = async (post: MyPost) => {
    const nextStatus = post.status === "open" ? "closed" : "open";
    setBusyKey(`post-${post.id}`);
    try {
      await apiFetch(`/posts/${post.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update post",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeletePost = async (postId: number) => {
    setBusyKey(`del-${postId}`);
    try {
      await apiFetch(`/posts/${postId}`, { method: "DELETE" });
      await loadData();
      await refreshBadges();
    } catch (err) {
      setFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to delete post",
      });
    } finally {
      setBusyKey(null);
    }
  };

  const pendingTotal = myPosts.reduce(
    (acc, p) => acc + (p.requests || []).filter((r) => r.status === "pending").length,
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight">
            My Huddles & Requests
          </h1>
          <p className="text-sm sm:text-base text-[#6D6458] dark:text-[#A59B8E] mt-1">
            Approve folks into your Huddle's shared group chat, or check the requests you sent.
          </p>
        </div>
        <Link
          to="/start-huddle"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#C85A3A] hover:bg-[#B24D30] text-white text-sm font-semibold transition-colors shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          Start a Huddle
        </Link>
      </div>

      {feedback && (
        <div
          className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl text-sm border ${
            feedback.type === "error"
              ? "bg-[#FDF1EC] border-[#F2C6B6] text-[#B34B2D] dark:bg-[#3A231C] dark:border-[#5C3529] dark:text-[#F2A88F]"
              : "bg-[#EBF3F1] border-[#CFE3DD] text-[#2F5D50] dark:bg-[#1B2E29] dark:border-[#2C4A42] dark:text-[#82C9B4]"
          }`}
        >
          <span>{feedback.message}</span>
          <button onClick={() => setFeedback(null)} className="p-1 opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="inline-flex p-1 rounded-xl bg-[#EFE9DE] dark:bg-[#26221E] border border-[#E4DDD0] dark:border-[#312B25]">
        <button
          type="button"
          onClick={() => setTab("hosting")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all flex items-center gap-2 ${
            tab === "hosting"
              ? "bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] shadow-xs"
              : "text-[#6D6458] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6]"
          }`}
        >
          Hosting ({myPosts.length})
          {pendingTotal > 0 && (
            <span className="px-2 py-0.5 rounded-full text-xs bg-[#C85A3A] text-white">
              {pendingTotal} new
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab("outgoing")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
            tab === "outgoing"
              ? "bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] shadow-xs"
              : "text-[#6D6458] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6]"
          }`}
        >
          My Requests ({outgoing.length})
        </button>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-44 rounded-2xl bg-[#F2ECE2] dark:bg-[#2B2621] animate-pulse" />
          ))}
        </div>
      ) : tab === "hosting" ? (
        myPosts.length === 0 ? (
          <div className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-10 text-center">
            <Sparkles className="w-8 h-8 text-[#C85A3A] dark:text-[#E89275] mx-auto mb-3" />
            <h3 className="font-display text-xl font-semibold mb-1">You haven't started a Huddle yet</h3>
            <p className="text-sm text-[#6D6458] dark:text-[#A59B8E] mb-5">
              Put out an invite for a coffee chat or virtual brainstorm on something you care about.
            </p>
            <Link
              to="/start-huddle"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C85A3A] text-white text-sm font-semibold"
            >
              <PlusCircle className="w-4 h-4" />
              Start Your First Huddle
            </Link>
          </div>
        ) : (
          <div className="space-y-5">
            {myPosts.map((post) => {
              const requests = post.requests || [];
              const pendingCount = requests.filter((r) => r.status === "pending").length;
              const approvedCount = requests.filter((r) => r.status === "approved").length;
              const maxMembers = post.max_members || 6;
              const currentMembers = approvedCount + 1;
              const isFull = currentMembers >= maxMembers;
              const isExpanded = Boolean(expandedPosts[post.id]);
              const visibleRequests = isExpanded ? requests : requests.slice(0, 2);

              return (
                <section
                  key={post.id}
                  className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl overflow-hidden shadow-2xs"
                >
                  <div className="p-5 sm:p-6 border-b border-[#EFE9DE] dark:border-[#2C2722]">
                    <div className="flex flex-wrap items-start justify-between gap-3 mb-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <InteractionBadge type={post.interaction_type} />
                        <FormatBadge format={post.format} />
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            post.status === "open"
                              ? "bg-[#EBF3F1] text-[#2F5D50] dark:bg-[#1B2E29] dark:text-[#82C9B4]"
                              : "bg-[#F0EAE0] text-[#7A7164] dark:bg-[#26221E] dark:text-[#A59B8E]"
                          }`}
                        >
                          {post.status === "open" ? "Open in Feed" : isFull ? "Closed (Full)" : "Closed"}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#F3EDE3] dark:bg-[#26221E] text-[#4A433A] dark:text-[#D4CBC0]">
                          <Users className="w-3 h-3" />
                          {currentMembers}/{maxMembers} in group
                        </span>
                        <span className="text-xs text-[#8C8275] dark:text-[#8F8578]">
                          Started {formatRelativeDate(post.created_at)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {post.group_conversation_id && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/messages?conversationId=${post.group_conversation_id}`)
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1F1D1A] dark:bg-[#F5EFE6] text-white dark:text-[#181512] text-xs font-semibold hover:bg-[#34302A] dark:hover:bg-[#E7DFD2]"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Open Group Chat
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyKey === `post-${post.id}` || (post.status !== "open" && isFull)}
                          title={post.status !== "open" && isFull ? "Huddle has reached max member capacity" : undefined}
                          onClick={() => handleTogglePostStatus(post)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] text-xs font-semibold text-[#574F45] dark:text-[#C7BEB0] hover:bg-[#FAF7F2] dark:hover:bg-[#26221E] disabled:opacity-50"
                        >
                          {post.status === "open" ? (
                            <>
                              <Lock className="w-3.5 h-3.5" /> Close
                            </>
                          ) : (
                            <>
                              <Unlock className="w-3.5 h-3.5" /> Reopen
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `del-${post.id}`}
                          onClick={() => handleDeletePost(post.id)}
                          title="Delete Huddle"
                          className="p-1.5 rounded-lg text-[#8C8275] dark:text-[#8F8578] hover:text-[#B34B2D] dark:hover:text-[#F2A88F] hover:bg-[#FDF1EC] dark:hover:bg-[#3A231C]"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <h2 className="font-display text-xl font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] mb-1.5">
                      {post.title}
                    </h2>
                    <p className="text-sm text-[#574F45] dark:text-[#C7BEB0] line-clamp-2">{post.description}</p>
                    {post.date_status === "confirmed" && post.date_scheduled_at && (
                      <p className="inline-flex items-center gap-1.5 mt-2 text-xs font-semibold text-[#2F5D50] dark:text-[#7EC4B0]">
                        <CalendarCheck className="w-3.5 h-3.5" />
                        Group Knowledge Date set: {formatDateTime(post.date_scheduled_at)}
                      </p>
                    )}
                  </div>

                  <div className="bg-[#FAF7F2]/60 dark:bg-[#181512]/70 p-5 sm:p-6">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E]">
                        Count Me In Requests ({requests.length})
                      </h3>
                      {pendingCount > 0 && (
                        <span className="text-xs font-semibold text-[#C85A3A] dark:text-[#E89275]">
                          {pendingCount} waiting for your reply
                        </span>
                      )}
                    </div>

                    {requests.length === 0 ? (
                      <p className="text-sm text-[#8C8275] dark:text-[#8F8578] italic">
                        No requests yet. Once someone says Count Me In from the Feed, they'll appear here.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {visibleRequests.map((req) => (
                          <div
                            key={req.id}
                            className="bg-white dark:bg-[#24201C] border border-[#E8E1D5] dark:border-[#312B25] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                          >
                            <div className="space-y-2 min-w-0">
                              <div className="flex items-center gap-2.5">
                                <Link to={`/profile/${req.requester.id}`}>
                                  <Avatar
                                    name={req.requester.name}
                                    color={req.requester.avatar_color}
                                    size="sm"
                                  />
                                </Link>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <ProfileHoverCard
                                      userId={req.requester.id}
                                      initialUser={req.requester}
                                    >
                                      <Link
                                        to={`/profile/${req.requester.id}`}
                                        className="text-sm font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] hover:text-[#C85A3A] dark:hover:text-[#E89275]"
                                      >
                                        {req.requester.name}
                                      </Link>
                                    </ProfileHoverCard>
                                    <span className="text-xs text-[#8C8275] dark:text-[#8F8578]">
                                      · {formatRelativeDate(req.created_at)}
                                    </span>
                                  </div>
                                  <p className="text-xs text-[#6D6458] dark:text-[#A59B8E] truncate">
                                    {req.requester.headline || req.requester.location}
                                  </p>
                                </div>
                              </div>

                              {req.note && (
                                <p className="text-sm text-[#3E3831] dark:text-[#D4CBC0] bg-[#FAF7F2] dark:bg-[#1C1916] rounded-lg px-3 py-2 border border-[#EFE9DE] dark:border-[#312B25]">
                                  “{req.note}”
                                </p>
                              )}

                              {req.requester.can_share?.length > 0 && (
                                <div className="flex flex-wrap gap-1">
                                  {req.requester.can_share.slice(0, 4).map((tag) => (
                                    <span
                                      key={tag}
                                      className="px-2 py-0.5 rounded-md bg-[#F4EFE6] dark:bg-[#2B2621] text-[11px] text-[#5B5246] dark:text-[#C7BEB0]"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {req.status === "pending" && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyKey === `req-${req.id}`}
                                    onClick={() => handleRespond(req.id, "pass")}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] text-xs font-semibold text-[#6D6458] dark:text-[#A59B8E] hover:bg-[#FAF7F2] dark:hover:bg-[#2B2621]"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    Pass
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyKey === `req-${req.id}` || isFull}
                                    title={isFull ? `Group is full (${maxMembers}/${maxMembers})` : undefined}
                                    onClick={() => handleRespond(req.id, "approve")}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2F5D50] hover:bg-[#254A40] dark:bg-[#3A7262] dark:hover:bg-[#2F5D50] text-white text-xs font-semibold shadow-xs transition-colors disabled:opacity-50"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    {isFull
                                      ? "Group Full"
                                      : approvedCount > 0
                                        ? "Approve into Group"
                                        : "Approve & Open Group"}
                                  </button>
                                </>
                              )}

                              {req.status === "approved" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    navigate(`/messages?conversationId=${req.conversation_id}`)
                                  }
                                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#1F1D1A] hover:bg-[#34302A] dark:bg-[#F5EFE6] dark:hover:bg-[#E7DFD2] text-white dark:text-[#181512] text-xs font-semibold transition-colors"
                                >
                                  <MessageCircle className="w-3.5 h-3.5" />
                                  Open Group Chat →
                                </button>
                              )}

                              {req.status === "passed" && (
                                <span className="px-3 py-1.5 rounded-full bg-[#F3EDE3] dark:bg-[#2B2621] text-xs font-medium text-[#8C8275] dark:text-[#A59B8E]">
                                  Passed
                                </span>
                              )}
                            </div>
                          </div>
                        ))}

                        {requests.length > 2 && (
                          <div className="pt-1 flex justify-center">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedPosts((prev) => ({
                                  ...prev,
                                  [post.id]: !isExpanded,
                                }))
                              }
                              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] hover:bg-[#FAF7F2] dark:hover:bg-[#2B2621] text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] transition-colors"
                            >
                              {isExpanded ? "Show less" : `Show more (${requests.length - 2} more)`}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )
      ) : outgoing.length === 0 ? (
        <div className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-10 text-center">
          <Sparkles className="w-8 h-8 text-[#C85A3A] dark:text-[#E89275] mx-auto mb-3" />
          <h3 className="font-display text-xl font-semibold mb-1">No outgoing requests yet</h3>
          <p className="text-sm text-[#6D6458] dark:text-[#A59B8E] mb-5">
            Explore the Feed and hit “Count Me In” on any Knowledge Date that sparks your curiosity.
          </p>
          <Link
            to="/feed"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1F1D1A] dark:bg-[#F5EFE6] text-white dark:text-[#181512] text-sm font-semibold"
          >
            Browse Feed →
          </Link>
        </div>
      ) : (
        <div className="space-y-3.5">
          {outgoing.map((req) => (
            <div
              key={req.id}
              className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs"
            >
              <div className="space-y-2 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {req.post.interaction_type && (
                    <InteractionBadge type={req.post.interaction_type} />
                  )}
                  <FormatBadge format={req.post.format} />
                  {req.status === "pending" && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FEF6E6] dark:bg-[#332714] text-[#9A6715] dark:text-[#F0C06D] border border-[#F5DFAF] dark:border-[#523E1E]">
                      <Clock className="w-3 h-3" /> Pending Host Review
                    </span>
                  )}
                  {req.status === "approved" && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#EBF3F1] dark:bg-[#1B2E29] text-[#2F5D50] dark:text-[#82C9B4] border border-[#CFE3DD] dark:border-[#2C4A42]">
                      <Check className="w-3 h-3" /> Approved in Group ({req.group_member_count})
                    </span>
                  )}
                  {req.status === "passed" && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-[#F3EDE3] dark:bg-[#26221E] text-[#7A7164] dark:text-[#A59B8E]">
                      Passed
                    </span>
                  )}
                </div>

                <h3 className="font-display text-lg font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
                  {req.post.title}
                </h3>

                <div className="flex items-center gap-2 text-xs text-[#6D6458] dark:text-[#A59B8E]">
                  <Avatar name={req.host.name} color={req.host.avatar_color} size="xs" />
                  <span>
                    Hosted by{" "}
                    <Link
                      to={`/profile/${req.host.id}`}
                      className="font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] hover:text-[#C85A3A] dark:hover:text-[#E89275]"
                    >
                      {req.host.name}
                    </Link>
                  </span>
                  <span>· Sent {formatRelativeDate(req.created_at)}</span>
                </div>

                {req.note && (
                  <p className="text-xs text-[#574F45] dark:text-[#C7BEB0] bg-[#FAF7F2] dark:bg-[#24201C] rounded-lg px-3 py-2 border border-[#EFE9DE] dark:border-[#312B25]">
                    Your note: “{req.note}”
                  </p>
                )}
              </div>

              {req.status === "approved" && req.conversation_id && (
                <div className="flex flex-col items-start sm:items-end gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/messages?conversationId=${req.conversation_id}`)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2F5D50] hover:bg-[#254A40] dark:bg-[#3A7262] dark:hover:bg-[#2F5D50] text-white text-xs font-semibold shadow-xs transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    Open Group Chat
                  </button>
                  {req.date_status === "confirmed" && req.date_scheduled_at && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2F5D50] dark:text-[#7EC4B0]">
                      <CalendarCheck className="w-3.5 h-3.5" />
                      Confirmed: {formatDateTime(req.date_scheduled_at)}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
