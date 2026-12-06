import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Search,
  Sparkles,
  Clock,
  MapPin,
  Users,
  CheckCircle2,
  MessageCircle,
  Send,
  X,
  PlusCircle,
  Globe,
} from "lucide-react";
import { apiFetch, formatAvailability, formatRelativeDate } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";
import FormatBadge from "../components/FormatBadge";
import type { FeedPost } from "../types";

export default function FeedPage() {
  const { user, socket, refreshBadges } = useAuth();
  const navigate = useNavigate();

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [formatFilter, setFormatFilter] = useState("");
  const [tagFilter, setTagFilter] = useState("");

  const [activeRequestPostId, setActiveRequestPostId] = useState<number | null>(null);
  const [noteText, setNoteText] = useState("");
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (search.trim()) params.set("search", search.trim());
      if (formatFilter) params.set("format", formatFilter);
      if (tagFilter) params.set("tag", tagFilter);
      const data = await apiFetch<{ posts: FeedPost[] }>(`/posts?${params.toString()}`);
      setPosts(data.posts || []);
    } catch (err) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load posts",
      });
    } finally {
      setLoading(false);
    }
  }, [search, formatFilter, tagFilter]);

  useEffect(() => {
    const timer = setTimeout(loadPosts, 150);
    return () => clearTimeout(timer);
  }, [loadPosts]);

  useEffect(() => {
    if (!socket) return;
    const onUpdated = () => loadPosts();
    socket.on("request:updated", onUpdated);
    socket.on("post:updated", onUpdated);
    return () => {
      socket.off("request:updated", onUpdated);
      socket.off("post:updated", onUpdated);
    };
  }, [socket, loadPosts]);

  const popularTags = useMemo(() => {
    const counts = new Map<string, number>();
    posts.forEach((p) => {
      (p.tags || []).forEach((t) => counts.set(t, (counts.get(t) || 0) + 1));
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag]) => tag);
  }, [posts]);

  const handleOpenComposer = (postId: number) => {
    setActiveRequestPostId(postId);
    setNoteText("");
  };

  const handleSendRequest = async (e: FormEvent, postId: number) => {
    e.preventDefault();
    setSubmittingId(postId);
    try {
      await apiFetch(`/posts/${postId}/requests`, {
        method: "POST",
        body: JSON.stringify({ note: noteText }),
      });
      setActiveRequestPostId(null);
      setNoteText("");
      setToast({
        type: "success",
        message: "Sent! The host will review your intro note and can add you to the Huddle group.",
      });
      await loadPosts();
      await refreshBadges();
    } catch (err) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to send request",
      });
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C85A3A] dark:text-[#E89275] mb-1.5">
            Curated Peer Exchange
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#1F1D1A] dark:text-[#F5EFE6] leading-tight">
            Where curious professionals{" "}
            <span className="italic font-medium text-[#C85A3A] dark:text-[#E89275]">huddle</span> over real craft.
          </h1>
          <p className="text-sm sm:text-[15px] text-[#6D6458] dark:text-[#A59B8E] mt-1.5 max-w-2xl">
            Focused, topic-led conversations with practitioners—say{" "}
            <span className="font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">Count Me In</span> to join a table and
            exchange ideas.
          </p>
        </div>
        <Link
          to="/start-huddle"
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#C85A3A] hover:bg-[#B24D30] text-white text-sm font-semibold shadow-xs transition-colors shrink-0"
        >
          <PlusCircle className="w-4 h-4" />
          Start a Huddle
        </Link>
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl text-sm border ${
            toast.type === "error"
              ? "bg-[#FDF1EC] border-[#F2C6B6] text-[#B34B2D] dark:bg-[#3A231C] dark:border-[#5C3529] dark:text-[#F2A88F]"
              : "bg-[#EBF3F1] border-[#CFE3DD] text-[#2F5D50] dark:bg-[#1B2E29] dark:border-[#2C4A42] dark:text-[#82C9B4]"
          }`}
        >
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} className="p-1 opacity-70 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Search & Filters */}
      <div className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-4 space-y-3 shadow-2xs">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#8C8275] dark:text-[#8F8578] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search topics, tags, or hosts..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#E2DAD0] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:bg-white dark:focus:bg-[#181512] focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
            />
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {[
              { value: "", label: "All Formats" },
              { value: "virtual", label: "Virtual" },
              { value: "in-person", label: "In-Person" },
            ].map((opt) => (
              <button
                key={opt.value || "all"}
                type="button"
                onClick={() => setFormatFilter(opt.value)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                  formatFilter === opt.value
                    ? "bg-[#1F1D1A] text-[#FAF7F2] dark:bg-[#F5EFE6] dark:text-[#181512]"
                    : "bg-[#F3EDE3] text-[#5B5246] hover:bg-[#E9E1D4] dark:bg-[#26221E] dark:text-[#C7BEB0] dark:hover:bg-[#302A24]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {(popularTags.length > 0 || tagFilter) && (
          <div className="flex items-center gap-2 flex-wrap pt-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8C8275] dark:text-[#8F8578]">
              Topics:
            </span>
            {tagFilter && (
              <button
                type="button"
                onClick={() => setTagFilter("")}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[#C85A3A] text-white"
              >
                #{tagFilter}
                <X className="w-3 h-3" />
              </button>
            )}
            {popularTags
              .filter((t) => t.toLowerCase() !== tagFilter.toLowerCase())
              .map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTagFilter(tag)}
                  className="px-2.5 py-1 rounded-full text-xs font-medium bg-[#F4EFE6] dark:bg-[#26221E] text-[#574F45] dark:text-[#C7BEB0] hover:bg-[#EAE2D4] dark:hover:bg-[#302A24] transition-colors"
                >
                  #{tag}
                </button>
              ))}
          </div>
        )}
      </div>

      {/* Posts Feed */}
      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-48 rounded-2xl bg-[#F2ECE2] dark:bg-[#2B2621] animate-pulse border border-[#E8E1D5] dark:border-[#312B25]"
            />
          ))}
        </div>
      ) : posts.length === 0 ? (
        <div className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-10 text-center">
          <Sparkles className="w-8 h-8 text-[#C85A3A] dark:text-[#E89275] mx-auto mb-3" />
          <h3 className="font-display text-xl font-semibold mb-1">No matching Huddles yet</h3>
          <p className="text-sm text-[#6D6458] dark:text-[#A59B8E] mb-5">
            Try clearing your filters or be the first to host a conversation on this topic.
          </p>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setFormatFilter("");
              setTagFilter("");
            }}
            className="px-4 py-2 rounded-xl bg-[#1F1D1A] dark:bg-[#F5EFE6] text-white dark:text-[#181512] text-sm font-medium"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {posts.map((post) => {
            const isMine = post.author_id === user?.id;
            const myReq = post.my_request;
            const isComposing = activeRequestPostId === post.id;

            return (
              <article
                key={post.id}
                className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-5 sm:p-6 shadow-2xs hover:border-[#D6CCBC] dark:hover:border-[#423A32] transition-colors"
              >
                <div className="flex items-start justify-between gap-3 mb-4">
                  <Link
                    to={`/profile/${post.author.id}`}
                    className="flex items-center gap-3 group min-w-0"
                  >
                    <Avatar
                      name={post.author.name}
                      color={post.author.avatar_color}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] group-hover:text-[#C85A3A] dark:group-hover:text-[#E89275] transition-colors">
                          {post.author.name}
                        </span>
                        {isMine && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#F3EDE3] dark:bg-[#26221E] text-[#6D6458] dark:text-[#A59B8E]">
                            You
                          </span>
                        )}
                        <span className="text-xs text-[#8C8275] dark:text-[#8F8578]">
                          · {formatRelativeDate(post.created_at)}
                        </span>
                      </div>
                      <p className="text-xs text-[#6D6458] dark:text-[#A59B8E] truncate">
                        {post.author.headline || post.author.location || "Huddle Member"}
                      </p>
                    </div>
                  </Link>

                  <FormatBadge format={post.format} />
                </div>

                <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] mb-2 leading-snug">
                  {post.title}
                </h2>
                <p className="text-sm sm:text-[15px] text-[#4A433A] dark:text-[#D4CBC0] leading-relaxed mb-4 whitespace-pre-line">
                  {post.description}
                </p>

                {post.tags?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {post.tags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTagFilter(t)}
                        className="px-2.5 py-1 rounded-lg bg-[#F5F0E7] dark:bg-[#26221E] hover:bg-[#EBE3D5] dark:hover:bg-[#302A24] text-xs font-medium text-[#574F45] dark:text-[#C7BEB0] transition-colors"
                      >
                        #{t}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#6D6458] dark:text-[#A59B8E] pb-4 border-b border-[#EFE9DE] dark:border-[#2C2722]">
                  {post.location_or_link && (
                    <span className="inline-flex items-center gap-1.5">
                      {post.format === "virtual" ? (
                        <Globe className="w-3.5 h-3.5 text-[#2F5D50] dark:text-[#7EC4B0]" />
                      ) : (
                        <MapPin className="w-3.5 h-3.5 text-[#B34B2D] dark:text-[#E89275]" />
                      )}
                      {post.location_or_link}
                    </span>
                  )}
                  {post.availability && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-[#9A8F80] dark:text-[#8F8578]" />
                      {formatAvailability(post.availability)}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-[#9A8F80] dark:text-[#8F8578]" />
                    {post.approved_count + 1}/{post.max_members || 6} in group
                    {post.request_count > 0 ? ` · ${post.request_count} interested` : ""}
                  </span>
                </div>

                <div className="pt-4">
                  {isMine ? (
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <span className="text-xs text-[#7A7164] dark:text-[#A59B8E]">
                        This is your Huddle.
                      </span>
                      <div className="flex items-center gap-2">
                        {post.group_conversation_id && (
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/messages?conversationId=${post.group_conversation_id}`)
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2F5D50] hover:bg-[#254A40] dark:bg-[#3A7262] dark:hover:bg-[#2F5D50] text-white text-xs font-semibold transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Open Group Chat
                          </button>
                        )}
                        <Link
                          to="/my-huddles"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4EFE6] dark:bg-[#26221E] hover:bg-[#EAE2D4] dark:hover:bg-[#302A24] text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] transition-colors"
                        >
                          Manage in My Huddles →
                        </Link>
                      </div>
                    </div>
                  ) : myReq ? (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs">
                        {myReq.status === "pending" && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#FEF6E6] dark:bg-[#332714] border border-[#F5DFAF] dark:border-[#523E1E] text-[#9A6715] dark:text-[#F0C06D] font-semibold">
                            <Clock className="w-3.5 h-3.5" />
                            Count Me In Sent · Waiting for {post.author.name.split(" ")[0]}
                          </span>
                        )}
                        {myReq.status === "approved" && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#EBF3F1] dark:bg-[#1B2E29] border border-[#CFE3DD] dark:border-[#2C4A42] text-[#2F5D50] dark:text-[#82C9B4] font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            You're in the group!
                          </span>
                        )}
                        {myReq.status === "passed" && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#F3EDE3] dark:bg-[#26221E] text-[#7A7164] dark:text-[#A59B8E] font-medium">
                            Host passed on this one
                          </span>
                        )}
                      </div>

                      {myReq.status === "approved" && myReq.conversation_id && (
                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/messages?conversationId=${myReq.conversation_id}`)
                          }
                          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-[#2F5D50] hover:bg-[#254A40] dark:bg-[#3A7262] dark:hover:bg-[#2F5D50] text-white text-xs font-semibold transition-colors"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          Open Group Chat & Plan Date
                        </button>
                      )}
                    </div>
                  ) : isComposing ? (
                    <form
                      onSubmit={(e) => handleSendRequest(e, post.id)}
                      className="bg-[#FAF7F2] dark:bg-[#24201C] border border-[#E4DDD0] dark:border-[#312B25] rounded-xl p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <label className="text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
                          Say hi to {post.author.name.split(" ")[0]} (optional vibe check)
                        </label>
                        <button
                          type="button"
                          onClick={() => setActiveRequestPostId(null)}
                          className="text-xs text-[#7A7164] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6]"
                        >
                          Cancel
                        </button>
                      </div>
                      <textarea
                        rows={2}
                        value={noteText}
                        onChange={(e) => setNoteText(e.target.value)}
                        placeholder={`Hey ${post.author.name.split(" ")[0]}! This topic caught my eye because...`}
                        className="w-full px-3 py-2 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#181512] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="submit"
                          disabled={submittingId === post.id}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C85A3A] hover:bg-[#B24D30] text-white text-xs font-semibold transition-colors disabled:opacity-60"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {submittingId === post.id ? "Sending..." : "Send Count Me In"}
                        </button>
                      </div>
                    </form>
                  ) : (
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs text-[#7A7164] dark:text-[#A59B8E]">
                        Interested? Send a quick note to join the group.
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenComposer(post.id)}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C85A3A] hover:bg-[#B24D30] text-white text-sm font-semibold shadow-xs transition-colors"
                      >
                        <Sparkles className="w-4 h-4" />
                        Count Me In
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
