import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  Award,
  BookOpen,
  Briefcase,
  GraduationCap,
  MapPin,
  MessageSquareQuote,
  Sparkles,
  Users,
} from "lucide-react";
import { apiFetch, formatRelativeDate } from "../lib/api";
import Avatar from "./Avatar";
import FormatBadge from "./FormatBadge";
import type {
  FeedbackItem,
  ProfileHostedPost,
  ProfileParticipatedPost,
  ProfileStats,
  User,
} from "../types";

interface FullProfilePayload {
  user: User;
  stats: ProfileStats;
  hosted_posts: ProfileHostedPost[];
  participated_posts: ProfileParticipatedPost[];
  feedback: FeedbackItem[];
}

const profileCache = new Map<number, FullProfilePayload>();

interface ProfileHoverCardProps {
  userId: number;
  initialUser?: {
    id: number;
    name: string;
    headline?: string;
    bio?: string;
    avatar_color?: string;
    location?: string;
    can_share?: string[];
    want_to_learn?: string[];
  };
  children: ReactNode;
}

const BOX_WIDTH = 420;
const BOX_MAX_HEIGHT = 400;
const GAP = 8;

export default function ProfileHoverCard({
  userId,
  initialUser,
  children,
}: ProfileHoverCardProps) {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; placeAbove: boolean }>({
    top: 0,
    left: 0,
    placeAbove: false,
  });
  const [data, setData] = useState<FullProfilePayload | null>(
    () => profileCache.get(userId) || null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const clearTimers = useCallback(() => {
    if (openTimerRef.current !== null) {
      window.clearTimeout(openTimerRef.current);
      openTimerRef.current = null;
    }
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearTimers();
  }, [clearTimers]);

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(BOX_WIDTH, vw - 24);

    const spaceBelow = vh - rect.bottom - GAP - 12;
    const spaceAbove = rect.top - GAP - 12;
    const placeAbove = spaceBelow < 260 && spaceAbove > spaceBelow;

    const top = placeAbove
      ? Math.max(12, rect.top - GAP)
      : Math.min(vh - 12, rect.bottom + GAP);

    const left = Math.max(12, Math.min(rect.left, vw - width - 12));

    setCoords({ top, left, placeAbove });
  }, []);

  const ensureLoaded = useCallback(async () => {
    const cached = profileCache.get(userId);
    if (cached) {
      setData(cached);
      return;
    }
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<FullProfilePayload>(`/users/${userId}`);
      profileCache.set(userId, res);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load profile");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  const scheduleOpen = useCallback(() => {
    clearTimers();
    openTimerRef.current = window.setTimeout(() => {
      updatePosition();
      setOpen(true);
      void ensureLoaded();
    }, 120);
  }, [clearTimers, ensureLoaded, updatePosition]);

  const scheduleClose = useCallback(() => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 220);
  }, [clearTimers]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = () => updatePosition();
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, updatePosition]);

  const profileUser = data?.user;
  const displayName = profileUser?.name || initialUser?.name || "Member";
  const displayColor = profileUser?.avatar_color || initialUser?.avatar_color || "#C85A3A";
  const displayHeadline = profileUser?.headline || initialUser?.headline || "Curious Huddle Member";
  const displayLocation = profileUser?.location || initialUser?.location || "";
  const displayBio = profileUser?.bio ?? initialUser?.bio ?? "";
  const canShare = profileUser?.can_share ?? initialUser?.can_share ?? [];
  const wantToLearn = profileUser?.want_to_learn ?? initialUser?.want_to_learn ?? [];
  const workList = profileUser?.work_experience || [];
  const eduList = profileUser?.education || [];
  const achList = profileUser?.achievements || [];

  return (
    <>
      <span
        ref={triggerRef}
        onMouseEnter={scheduleOpen}
        onMouseLeave={scheduleClose}
        className="inline-flex items-center"
      >
        {children}
      </span>

      {open &&
        createPortal(
          <div
            onMouseEnter={clearTimers}
            onMouseLeave={scheduleClose}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: "min(420px, calc(100vw - 24px))",
              transform: coords.placeAbove ? "translateY(-100%)" : undefined,
              zIndex: 60,
            }}
            className="rounded-2xl bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E0D7C8] dark:border-[#38312A] shadow-xl overflow-hidden"
          >
            <div
              style={{ maxHeight: `${BOX_MAX_HEIGHT}px` }}
              className="overflow-y-auto overscroll-contain p-5 space-y-4"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <Avatar name={displayName} color={displayColor} size="lg" />
                  <div className="min-w-0">
                    <h3 className="font-display text-lg font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] leading-snug">
                      {displayName}
                    </h3>
                    <p className="text-xs font-medium text-[#574F45] dark:text-[#C7BEB0] mt-0.5">
                      {displayHeadline}
                    </p>
                    {displayLocation && (
                      <p className="inline-flex items-center gap-1 text-[11px] text-[#7A7164] dark:text-[#A59B8E] mt-1">
                        <MapPin className="w-3 h-3 shrink-0" />
                        {displayLocation}
                      </p>
                    )}
                  </div>
                </div>

                <Link
                  to={`/profile/${userId}`}
                  onClick={() => setOpen(false)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F4EFE6] dark:bg-[#26221E] hover:bg-[#EAE2D4] dark:hover:bg-[#302A24] text-[11px] font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] shrink-0 transition-colors"
                >
                  Open
                  <ArrowUpRight className="w-3 h-3" />
                </Link>
              </div>

              {/* Bio */}
              {displayBio && (
                <p className="text-xs sm:text-[13px] text-[#3E3831] dark:text-[#D4CBC0] leading-relaxed">
                  {displayBio}
                </p>
              )}

              {/* Stats */}
              {data?.stats && (
                <div className="grid grid-cols-3 gap-2 py-3 border-y border-[#EFE9DE] dark:border-[#2C2722]">
                  <div className="px-2.5 py-2 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25]">
                    <p className="text-base font-bold font-display text-[#1F1D1A] dark:text-[#F5EFE6]">
                      {data.stats.confirmed_dates}
                    </p>
                    <p className="text-[10px] text-[#6D6458] dark:text-[#A59B8E] leading-tight">
                      Dates Agreed
                    </p>
                  </div>
                  <div className="px-2.5 py-2 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25]">
                    <p className="text-base font-bold font-display text-[#1F1D1A] dark:text-[#F5EFE6]">
                      {data.stats.total_posts}
                    </p>
                    <p className="text-[10px] text-[#6D6458] dark:text-[#A59B8E] leading-tight">
                      Hosted
                    </p>
                  </div>
                  <div className="px-2.5 py-2 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25]">
                    <p className="text-base font-bold font-display text-[#1F1D1A] dark:text-[#F5EFE6]">
                      {data.stats.participated_count}
                    </p>
                    <p className="text-[10px] text-[#6D6458] dark:text-[#A59B8E] leading-tight">
                      Participated
                    </p>
                  </div>
                </div>
              )}

              {/* Topics: Share & Learn */}
              {(canShare.length > 0 || wantToLearn.length > 0) && (
                <div className="space-y-3">
                  {canShare.length > 0 && (
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E] mb-1.5 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-[#C85A3A] dark:text-[#E89275]" />
                        Happy to Share
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {canShare.map((tag) => (
                          <span
                            key={tag}
                            className="px-2.5 py-0.5 rounded-full bg-[#FDF1EC] dark:bg-[#3A231C] border border-[#F6D6C9] dark:border-[#5C3529] text-[11px] font-medium text-[#B34B2D] dark:text-[#F2A88F]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {wantToLearn.length > 0 && (
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E] mb-1.5 flex items-center gap-1">
                        <BookOpen className="w-3 h-3 text-[#2F5D50] dark:text-[#7EC4B0]" />
                        Curious to Learn
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {wantToLearn.map((tag) => (
                          <span
                            key={tag}
                            className="px-2.5 py-0.5 rounded-full bg-[#EBF3F1] dark:bg-[#1B2E29] border border-[#CFE3DD] dark:border-[#2C4A42] text-[11px] font-medium text-[#2F5D50] dark:text-[#82C9B4]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {loading && !data && (
                <div className="space-y-2 py-1">
                  <div className="h-3.5 w-2/3 rounded bg-[#F2ECE2] dark:bg-[#2B2621] animate-pulse" />
                  <div className="h-12 w-full rounded-xl bg-[#F2ECE2] dark:bg-[#2B2621] animate-pulse" />
                </div>
              )}

              {error && (
                <p className="text-xs text-[#B34B2D] dark:text-[#F2A88F] bg-[#FDF1EC] dark:bg-[#3A231C] border border-[#F2C6B6] dark:border-[#5C3529] rounded-lg px-3 py-2">
                  {error}
                </p>
              )}

              {/* Background: Working, Education, Achievements */}
              {(workList.length > 0 || eduList.length > 0 || achList.length > 0) && (
                <div className="space-y-3 pt-3 border-t border-[#EFE9DE] dark:border-[#2C2722]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E]">
                    Background &amp; Highlights
                  </p>

                  {workList.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-[#574F45] dark:text-[#C7BEB0] flex items-center gap-1.5">
                        <Briefcase className="w-3 h-3 text-[#C85A3A] dark:text-[#E89275]" />
                        Working
                      </p>
                      {workList.map((w) => (
                        <div
                          key={w.id}
                          className="p-2.5 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] space-y-0.5"
                        >
                          <p className="text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
                            {w.role}
                          </p>
                          <p className="text-[11px] text-[#574F45] dark:text-[#C7BEB0]">
                            {w.organization}
                            {w.period ? ` · ${w.period}` : ""}
                          </p>
                          {w.description && (
                            <p className="text-[11px] text-[#6D6458] dark:text-[#A59B8E] leading-relaxed">
                              {w.description}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {eduList.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-[#574F45] dark:text-[#C7BEB0] flex items-center gap-1.5">
                        <GraduationCap className="w-3 h-3 text-[#2F5D50] dark:text-[#7EC4B0]" />
                        Education
                      </p>
                      {eduList.map((ed) => (
                        <div
                          key={ed.id}
                          className="p-2.5 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] space-y-0.5"
                        >
                          <p className="text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
                            {ed.degree}
                          </p>
                          <p className="text-[11px] text-[#574F45] dark:text-[#C7BEB0]">
                            {ed.institution}
                            {ed.period ? ` · ${ed.period}` : ""}
                          </p>
                          {ed.details && (
                            <p className="text-[11px] text-[#6D6458] dark:text-[#A59B8E] leading-relaxed">
                              {ed.details}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {achList.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-semibold text-[#574F45] dark:text-[#C7BEB0] flex items-center gap-1.5">
                        <Award className="w-3 h-3 text-[#B5651D] dark:text-[#E5A05D]" />
                        Achievements &amp; Milestones
                      </p>
                      {achList.map((a) => (
                        <div
                          key={a.id}
                          className="p-2.5 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded-full bg-[#EFE9DE] dark:bg-[#2B2621] text-[10px] font-semibold uppercase tracking-wide text-[#5B5246] dark:text-[#C7BEB0]">
                              {a.kind}
                            </span>
                            {a.year && (
                              <span className="text-[10px] text-[#7A7164] dark:text-[#A59B8E]">
                                {a.year}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
                            {a.title}
                          </p>
                          {a.context && (
                            <p className="text-[11px] text-[#6D6458] dark:text-[#A59B8E]">
                              {a.context}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Huddles History */}
              {data && (data.hosted_posts.length > 0 || data.participated_posts.length > 0) && (
                <div className="space-y-2.5 pt-3 border-t border-[#EFE9DE] dark:border-[#2C2722]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E] flex items-center gap-1.5">
                    <Users className="w-3 h-3" />
                    Recent Huddles
                  </p>
                  <div className="space-y-2">
                    {data.hosted_posts.map((hp) => (
                      <div
                        key={`hosted-${hp.id}`}
                        className="p-2.5 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-[#C85A3A] dark:text-[#E89275]">
                            Hosted · {hp.status}
                          </span>
                          <FormatBadge format={hp.format} />
                        </div>
                        <p className="text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] leading-snug">
                          {hp.title}
                        </p>
                      </div>
                    ))}
                    {data.participated_posts.map((pp) => (
                      <div
                        key={`part-${pp.id}`}
                        className="p-2.5 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-[#2F5D50] dark:text-[#7EC4B0]">
                            Joined · by {pp.host.name.split(" ")[0]}
                          </span>
                          <FormatBadge format={pp.format} />
                        </div>
                        <p className="text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] leading-snug">
                          {pp.title}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Peer Feedback */}
              {data && data.feedback.length > 0 && (
                <div className="space-y-2 pt-3 border-t border-[#EFE9DE] dark:border-[#2C2722]">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E] flex items-center gap-1.5">
                    <MessageSquareQuote className="w-3 h-3 text-[#C85A3A] dark:text-[#E89275]" />
                    Peer Feedback ({data.feedback.length})
                  </p>
                  <div className="space-y-2">
                    {data.feedback.map((fb) => (
                      <div
                        key={fb.id}
                        className="p-2.5 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
                            {fb.reviewer.name}
                          </span>
                          {fb.highlight_tag && (
                            <span className="px-2 py-0.5 rounded-full bg-white dark:bg-[#1C1916] border border-[#E2D9CA] dark:border-[#3A332C] text-[10px] font-medium text-[#4C453B] dark:text-[#D4CBC0]">
                              {fb.highlight_tag}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-[#3E3831] dark:text-[#D4CBC0] leading-relaxed">
                          &ldquo;{fb.comment}&rdquo;
                        </p>
                        <p className="text-[10px] text-[#8C8275] dark:text-[#8F8578]">
                          {formatRelativeDate(fb.created_at)}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
