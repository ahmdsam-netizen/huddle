import { useCallback, useEffect, useRef, useState, type FormEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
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
  RotateCcw,
} from "lucide-react";
import { apiFetch, formatAvailability, formatRelativeDate } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";
import FormatBadge from "../components/FormatBadge";
import InteractionBadge, { INTERACTION_META } from "../components/InteractionBadge";
import { ProfileSummaryBox } from "../components/ProfileHoverCard";
import type { FeedPost, HuddleInterestPreference } from "../types";

const SWIPE_THRESHOLD = 90;
const MAX_TILT_DEG = 10;

export default function FeedPage() {
  const { user, socket, refreshBadges } = useAuth();
  const navigate = useNavigate();

  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [dismissedIds, setDismissedIds] = useState<Set<number>>(() => new Set());
  const [loading, setLoading] = useState(true);

  const [activeRequestPostId, setActiveRequestPostId] = useState<number | null>(null);
  const [noteText, setNoteText] = useState("");
  const [submittingId, setSubmittingId] = useState<number | null>(null);
  const [toast, setToast] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [exitDirection, setExitDirection] = useState<"left" | "right" | null>(null);
  const [showOwnerProfile, setShowOwnerProfile] = useState(false);

  const cardRef = useRef<HTMLElement | null>(null);
  const dragXRef = useRef(0);
  const swipingRef = useRef(false);
  const pointerStateRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    engaged: boolean;
  }>({ active: false, pointerId: null, startX: 0, engaged: false });

  const visiblePosts = posts.filter((p) => !dismissedIds.has(p.id));
  const currentPost = visiblePosts[0] || null;
  const totalCount = posts.length;

  const loadPosts = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ posts: FeedPost[] }>("/posts");
      setPosts(data.posts || []);
    } catch (err) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to load posts",
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPosts();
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

  const advanceCard = useCallback((postId: number) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(postId);
      return next;
    });
    setActiveRequestPostId(null);
    setNoteText("");
    setShowOwnerProfile(false);
    setDragX(0);
    dragXRef.current = 0;
    setExitDirection(null);
    setIsDragging(false);
    swipingRef.current = false;
  }, []);

  const commitSwipe = useCallback(
    async (post: FeedPost, direction: "left" | "right") => {
      if (swipingRef.current) return;
      swipingRef.current = true;

      const preference: HuddleInterestPreference =
        direction === "right" ? "interesting" : "not_interesting";

      setIsDragging(false);
      setExitDirection(direction);
      const targetX = direction === "right" ? 160 : -160;
      setDragX(targetX);
      dragXRef.current = targetX;

      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, my_interest: preference } : p))
      );

      const savePromise = apiFetch(`/posts/${post.id}/interest`, {
        method: "PUT",
        body: JSON.stringify({ preference }),
      });

      window.setTimeout(() => {
        advanceCard(post.id);
      }, 220);

      try {
        await savePromise;
        setToast(null);
      } catch (err) {
        setToast({
          type: "error",
          message: err instanceof Error ? err.message : "Failed to save preference",
        });
      }
    },
    [advanceCard]
  );

  // Three-finger horizontal swipe gesture on touch devices
  useEffect(() => {
    const el = cardRef.current;
    if (!el || !currentPost) return;

    let threeFingerActive = false;
    let startX = 0;

    const avgTouchX = (touches: TouchList) => {
      const count = Math.min(3, touches.length);
      let sum = 0;
      for (let i = 0; i < count; i++) {
        sum += touches[i].clientX;
      }
      return sum / count;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (swipingRef.current) return;
      if (e.touches.length === 3) {
        threeFingerActive = true;
        startX = avgTouchX(e.touches);
        setIsDragging(true);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (swipingRef.current) return;
      if (!threeFingerActive && e.touches.length === 3) {
        threeFingerActive = true;
        startX = avgTouchX(e.touches);
        setIsDragging(true);
      }
      if (threeFingerActive && e.touches.length === 3) {
        e.preventDefault();
        const dx = avgTouchX(e.touches) - startX;
        dragXRef.current = dx;
        setDragX(dx);
      }
    };

    const finishThreeFinger = (e: TouchEvent) => {
      if (!threeFingerActive) return;
      if (e.touches.length >= 3) return;
      threeFingerActive = false;
      setIsDragging(false);

      const finalDx = dragXRef.current;
      if (finalDx >= SWIPE_THRESHOLD) {
        void commitSwipe(currentPost, "right");
      } else if (finalDx <= -SWIPE_THRESHOLD) {
        void commitSwipe(currentPost, "left");
      } else {
        dragXRef.current = 0;
        setDragX(0);
      }
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", finishThreeFinger, { passive: true });
    el.addEventListener("touchcancel", finishThreeFinger, { passive: true });

    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", finishThreeFinger);
      el.removeEventListener("touchcancel", finishThreeFinger);
    };
  }, [currentPost, commitSwipe]);

  // Keyboard shortcuts (Left/Right arrow when not typing)
  useEffect(() => {
    if (!currentPost) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("input, textarea, select")) return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        void commitSwipe(currentPost, "right");
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        void commitSwipe(currentPost, "left");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentPost, commitSwipe]);

  const handlePointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === "touch" || e.button !== 0 || swipingRef.current) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, a, input, textarea, select, label")) return;

    pointerStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      engaged: false,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const st = pointerStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId || swipingRef.current) return;
    const dx = e.clientX - st.startX;
    if (!st.engaged && Math.abs(dx) > 8) {
      st.engaged = true;
      setIsDragging(true);
    }
    if (st.engaged) {
      dragXRef.current = dx;
      setDragX(dx);
    }
  };

  const handlePointerEnd = (e: ReactPointerEvent<HTMLElement>) => {
    const st = pointerStateRef.current;
    if (!st.active || st.pointerId !== e.pointerId) return;
    const wasEngaged = st.engaged;
    pointerStateRef.current = { active: false, pointerId: null, startX: 0, engaged: false };
    if (!wasEngaged || !currentPost) return;

    setIsDragging(false);
    const finalDx = dragXRef.current;
    if (finalDx >= SWIPE_THRESHOLD) {
      void commitSwipe(currentPost, "right");
    } else if (finalDx <= -SWIPE_THRESHOLD) {
      void commitSwipe(currentPost, "left");
    } else {
      dragXRef.current = 0;
      setDragX(0);
    }
  };

  const handleOpenComposer = (post: FeedPost) => {
    if ((post.pending_count ?? 0) >= 20) {
      setToast({
        type: "error",
        message: "This Huddle has too many pending requests. Please propose your request later.",
      });
      return;
    }
    setActiveRequestPostId(post.id);
    setNoteText("");
  };

  const handleSendRequest = async (e: FormEvent, post: FeedPost) => {
    e.preventDefault();
    if (swipingRef.current) return;
    setSubmittingId(post.id);
    try {
      await apiFetch(`/posts/${post.id}/requests`, {
        method: "POST",
        body: JSON.stringify({ note: noteText }),
      });

      swipingRef.current = true;
      setIsDragging(false);
      setExitDirection("right");
      setDragX(160);
      dragXRef.current = 160;

      setPosts((prev) =>
        prev.map((p) => (p.id === post.id ? { ...p, my_interest: "interesting" } : p))
      );
      setToast(null);

      window.setTimeout(() => {
        advanceCard(post.id);
      }, 220);

      void refreshBadges();
    } catch (err) {
      setToast({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to send request",
      });
    } finally {
      setSubmittingId(null);
    }
  };

  const handleResetDeck = async () => {
    setDismissedIds(new Set());
    setActiveRequestPostId(null);
    setShowOwnerProfile(false);
    setDragX(0);
    dragXRef.current = 0;
    setExitDirection(null);
    await loadPosts();
  };

  const tiltDeg = Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, dragX * 0.08));
  const rightStampOpacity = dragX > 20 ? Math.min(1, (dragX - 20) / 70) : 0;
  const leftStampOpacity = dragX < -20 ? Math.min(1, (-dragX - 20) / 70) : 0;

  return (
    <div className="min-h-[calc(100vh-140px)] md:min-h-[calc(100vh-64px)] flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C85A3A] dark:text-[#E89275] mb-1.5">
            Curated Peer Exchange
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-[-0.025em] text-[#1F1D1A] dark:text-[#F5EFE6] leading-tight">
            Where curious professionals{" "}
            <span className="italic font-medium text-[#C85A3A] dark:text-[#E89275]">huddle</span> over real craft.
          </h1>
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

      {/* Single-Card Feed Deck */}
      <div className="flex-1 flex items-center justify-center py-4">
        {loading ? (
          <div className="w-full max-w-2xl mx-auto">
            <div className="h-80 rounded-2xl bg-[#F2ECE2] dark:bg-[#2B2621] animate-pulse border border-[#E8E1D5] dark:border-[#312B25]" />
          </div>
        ) : posts.length === 0 ? (
          <div className="w-full max-w-2xl mx-auto bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-10 text-center">
            <Sparkles className="w-8 h-8 text-[#C85A3A] dark:text-[#E89275] mx-auto mb-3" />
            <h3 className="font-display text-xl font-semibold mb-1">No Huddles yet</h3>
            <p className="text-sm text-[#6D6458] dark:text-[#A59B8E] mb-5">
              Be the first to host a conversation on a topic you care about.
            </p>
            <Link
              to="/start-huddle"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#1F1D1A] dark:bg-[#F5EFE6] text-white dark:text-[#181512] text-sm font-medium"
            >
              <PlusCircle className="w-4 h-4" />
              Start a Huddle
            </Link>
          </div>
        ) : !currentPost ? (
          <div className="w-full max-w-2xl mx-auto bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-10 text-center space-y-4">
            <Sparkles className="w-8 h-8 text-[#C85A3A] dark:text-[#E89275] mx-auto" />
            <div>
              <h3 className="font-display text-2xl font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
                You&apos;re all caught up
              </h3>
              <p className="text-sm text-[#6D6458] dark:text-[#A59B8E] mt-1 max-w-md mx-auto">
                You&apos;ve reviewed all {totalCount} Huddle{totalCount === 1 ? "" : "s"} in this session.
                Reload to see your newly personalized feed order, or review your marks in Configuration.
              </p>
            </div>
            <div className="flex items-center justify-center gap-3 flex-wrap pt-1">
              <button
                type="button"
                onClick={handleResetDeck}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#1F1D1A] dark:bg-[#F5EFE6] text-white dark:text-[#181512] text-sm font-semibold"
              >
                <RotateCcw className="w-4 h-4" />
                Refresh Personalized Feed
              </button>
              <Link
                to="/configuration"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] text-sm font-semibold text-[#574F45] dark:text-[#C7BEB0] hover:bg-[#FAF7F2] dark:hover:bg-[#26221E]"
              >
                View Marked Huddles
              </Link>
            </div>
          </div>
        ) : (
          <div className="w-full mx-auto flex flex-col xl:flex-row items-center xl:items-stretch justify-center">
            {/* Stacked Deck Container (constant width, glides smoothly left when profile opens) */}
            <div className="relative overflow-visible pb-3 w-full max-w-[560px] shrink-0 transition-transform duration-300 ease-out">
            {visiblePosts.length > 2 && (
              <div
                aria-hidden="true"
                className="absolute inset-x-6 -bottom-1 h-10 rounded-2xl bg-[#F4EFE6] dark:bg-[#191613] border border-[#E8E1D5] dark:border-[#2C2722]"
              />
            )}
            {visiblePosts.length > 1 && (
              <div
                aria-hidden="true"
                className="absolute inset-x-3 bottom-1 h-10 rounded-2xl bg-[#FAF7F2] dark:bg-[#1F1B18] border border-[#E8E1D5] dark:border-[#312B25]"
              />
            )}

            {(() => {
              const post = currentPost;
              const isMine = post.author_id === user?.id;
              const myReq = post.my_request;
              const isComposing = activeRequestPostId === post.id;

              return (
                <article
                  key={post.id}
                  ref={cardRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerEnd}
                  onPointerCancel={handlePointerEnd}
                  style={{
                    transform: `rotate(${tiltDeg}deg)`,
                    transformOrigin: "50% 85%",
                    opacity: exitDirection ? 0 : 1,
                    transition: isDragging
                      ? "none"
                      : "transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.22s ease, border-color 0.2s ease",
                    touchAction: "pan-y",
                  }}
                  className={`relative select-none cursor-grab active:cursor-grabbing bg-[#FFFDF9] dark:bg-[#1C1916] border rounded-2xl p-5 sm:p-7 shadow-sm ${
                    dragX > 25
                      ? "border-[#2F5D50] dark:border-[#7EC4B0]"
                      : dragX < -25
                        ? "border-[#C85A3A] dark:border-[#E89275]"
                        : "border-[#E8E1D5] dark:border-[#312B25]"
                  }`}
                >
                  {/* Live Tilt Overlay Stamps */}
                  {rightStampOpacity > 0 && (
                    <div
                      style={{ opacity: rightStampOpacity }}
                      className="pointer-events-none absolute top-5 left-5 z-10 px-3 py-1 rounded-xl border-2 border-[#2F5D50] dark:border-[#82C9B4] bg-[#EBF3F1]/95 dark:bg-[#1B2E29]/95 text-[#2F5D50] dark:text-[#82C9B4] text-xs font-bold uppercase tracking-wider -rotate-6"
                    >
                      Interesting
                    </div>
                  )}
                  {leftStampOpacity > 0 && (
                    <div
                      style={{ opacity: leftStampOpacity }}
                      className="pointer-events-none absolute top-5 right-5 z-10 px-3 py-1 rounded-xl border-2 border-[#B34B2D] dark:border-[#F2A88F] bg-[#FDF1EC]/95 dark:bg-[#3A231C]/95 text-[#B34B2D] dark:text-[#F2A88F] text-xs font-bold uppercase tracking-wider rotate-6"
                    >
                      Not Interesting
                    </div>
                  )}

                  <div className="flex items-start justify-between gap-3 mb-4">
                    <button
                      type="button"
                      onClick={() => setShowOwnerProfile((prev) => !prev)}
                      aria-expanded={showOwnerProfile}
                      className="flex items-center gap-3 group min-w-0 text-left cursor-pointer"
                    >
                      <Avatar
                        name={post.author.name}
                        color={post.author.avatar_color}
                        size="md"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`text-sm font-semibold transition-colors ${
                              showOwnerProfile
                                ? "text-[#C85A3A] dark:text-[#E89275]"
                                : "text-[#1F1D1A] dark:text-[#F5EFE6] group-hover:text-[#C85A3A] dark:group-hover:text-[#E89275]"
                            }`}
                          >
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
                    </button>

                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      <InteractionBadge type={post.interaction_type} />
                      <FormatBadge format={post.format} />
                    </div>
                  </div>

                  <h2 className="font-display text-2xl sm:text-[26px] font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] mb-2.5 leading-snug">
                    {post.title}
                  </h2>
                  <p className="text-sm sm:text-[15px] text-[#4A433A] dark:text-[#D4CBC0] leading-relaxed mb-4 whitespace-pre-line">
                    {post.description}
                  </p>

                  {post.tags?.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {post.tags.map((t) => (
                        <span
                          key={t}
                          className="px-2.5 py-1 rounded-lg bg-[#F5F0E7] dark:bg-[#26221E] text-xs font-medium text-[#574F45] dark:text-[#C7BEB0]"
                        >
                          #{t}
                        </span>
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

                  {/* Action / Count Me In Section */}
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
                              You&apos;re in the group!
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
                            Open Group Chat &amp; Plan Date
                          </button>
                        )}
                      </div>
                    ) : isComposing ? (
                      <form
                        onSubmit={(e) => handleSendRequest(e, post)}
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
                          {(INTERACTION_META[post.interaction_type || "learn"] || INTERACTION_META.learn).feedPrompt}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenComposer(post)}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C85A3A] hover:bg-[#B24D30] text-white text-sm font-semibold shadow-xs transition-colors shrink-0"
                        >
                          <Sparkles className="w-4 h-4" />
                          Count Me In
                        </button>
                      </div>
                    )}
                  </div>
                </article>
              );
            })()}
          </div>

            {/* Desktop side-by-side animated slot (smoothly pushes Huddle left without shrinking it) */}
            <div
              aria-hidden={!showOwnerProfile}
              className={`hidden xl:block xl:relative shrink-0 overflow-hidden transition-[width,margin,opacity] duration-300 ease-out ${
                showOwnerProfile
                  ? "xl:w-[360px] xl:ml-6 opacity-100 pointer-events-auto"
                  : "xl:w-0 xl:ml-0 opacity-0 pointer-events-none"
              }`}
            >
              <div className="xl:w-[360px] xl:absolute xl:left-0 xl:top-0 xl:bottom-3">
                <ProfileSummaryBox
                  userId={currentPost.author.id}
                  initialName={currentPost.author.name}
                  initialHeadline={currentPost.author.headline}
                  initialLocation={currentPost.author.location}
                  initialAvatarColor={currentPost.author.avatar_color}
                  fillHeight
                  className="shadow-sm border-[#E8E1D5] dark:border-[#312B25]"
                />
              </div>
            </div>

            {/* Narrower viewport stacked profile card */}
            {showOwnerProfile && (
              <div className="xl:hidden w-full max-w-[560px] mt-4">
                <ProfileSummaryBox
                  userId={currentPost.author.id}
                  initialName={currentPost.author.name}
                  initialHeadline={currentPost.author.headline}
                  initialLocation={currentPost.author.location}
                  initialAvatarColor={currentPost.author.avatar_color}
                  fillHeight
                  className="shadow-sm border-[#E8E1D5] dark:border-[#312B25]"
                />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
