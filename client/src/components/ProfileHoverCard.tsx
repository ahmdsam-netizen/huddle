import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { Award, Briefcase, GraduationCap, MapPin } from "lucide-react";
import { apiFetch } from "../lib/api";
import Avatar from "./Avatar";
import type { User } from "../types";

interface FullProfilePayload {
  user: User;
}

const profileCache = new Map<number, User>();

interface ProfileSummaryBoxProps {
  userId: number;
  initialName?: string;
  initialHeadline?: string;
  initialLocation?: string;
  initialAvatarColor?: string;
  initialBio?: string;
  maxHeight?: number;
  fillHeight?: boolean;
  className?: string;
  onNameClick?: () => void;
}

export function ProfileSummaryBox({
  userId,
  initialName,
  initialHeadline,
  initialLocation,
  initialAvatarColor,
  initialBio,
  maxHeight = 380,
  fillHeight = false,
  className = "",
  onNameClick,
}: ProfileSummaryBoxProps) {
  const [profileUser, setProfileUser] = useState<User | null>(
    () => profileCache.get(userId) || null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const cached = profileCache.get(userId);
    if (cached) {
      setProfileUser(cached);
      setLoading(false);
      setError("");
      return;
    }

    let cancelled = false;
    setProfileUser(null);
    setLoading(true);
    setError("");

    apiFetch<FullProfilePayload>(`/users/${userId}`)
      .then((res) => {
        profileCache.set(userId, res.user);
        if (!cancelled) {
          setProfileUser(res.user);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load profile");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const displayName = profileUser?.name || initialName || "Member";
  const displayAvatarColor = profileUser?.avatar_color || initialAvatarColor || "#C85A3A";
  const displayHeadline = profileUser?.headline ?? initialHeadline ?? "";
  const displayLocation = profileUser?.location ?? initialLocation ?? "";
  const displayBio = profileUser?.bio ?? initialBio ?? "";
  const workList = profileUser?.work_experience || [];
  const eduList = profileUser?.education || [];
  const achList = profileUser?.achievements || [];
  const hasBackground = workList.length > 0 || eduList.length > 0 || achList.length > 0;

  return (
    <div
      className={`rounded-2xl bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E0D7C8] dark:border-[#38312A] shadow-xl overflow-hidden ${
        fillHeight ? "h-full flex flex-col" : ""
      } ${className}`}
    >
      <div
        style={fillHeight ? undefined : { maxHeight: `${maxHeight}px` }}
        className={`overflow-y-auto overscroll-contain p-5 space-y-4 ${
          fillHeight ? "flex-1 min-h-0 max-h-[380px] xl:max-h-none" : ""
        }`}
      >
        {/* Profile Picture, Name, Working Position & Location */}
        <div className="flex items-start gap-3 min-w-0">
          <Avatar name={displayName} color={displayAvatarColor} size="lg" />
          <div className="min-w-0">
            <h3 className="font-display text-lg font-semibold leading-snug">
              <Link
                to={`/profile/${userId}`}
                onClick={onNameClick}
                className="text-[#1F1D1A] dark:text-[#F5EFE6] hover:text-[#C85A3A] dark:hover:text-[#E89275] hover:underline transition-colors"
              >
                {displayName}
              </Link>
            </h3>
            {displayHeadline && (
              <p className="text-xs font-medium text-[#574F45] dark:text-[#C7BEB0] mt-0.5">
                {displayHeadline}
              </p>
            )}
            {displayLocation && (
              <p className="inline-flex items-center gap-1 text-[11px] text-[#7A7164] dark:text-[#A59B8E] mt-1">
                <MapPin className="w-3 h-3 shrink-0" />
                {displayLocation}
              </p>
            )}
          </div>
        </div>

        {/* Description */}
        {displayBio && (
          <p className="text-xs sm:text-[13px] text-[#3E3831] dark:text-[#D4CBC0] leading-relaxed">
            {displayBio}
          </p>
        )}

        {loading && !profileUser && (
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

        {/* Working, Education, Achievements */}
        {hasBackground && (
          <div className="space-y-3 pt-3 border-t border-[#EFE9DE] dark:border-[#2C2722]">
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
                  Achievements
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

        {!loading && profileUser && !displayBio && !hasBackground && (
          <p className="text-xs text-[#7A7164] dark:text-[#A59B8E] italic">
            No description or background added yet.
          </p>
        )}
      </div>
    </div>
  );
}

interface ProfileHoverCardProps {
  userId: number;
  initialUser?: {
    id: number;
    name: string;
    headline?: string;
    location?: string;
    avatar_color?: string;
    bio?: string;
  };
  children: ReactNode;
}

const BOX_WIDTH = 400;
const BOX_MAX_HEIGHT = 380;
const GAP = 10;

export default function ProfileHoverCard({
  userId,
  initialUser,
  children,
}: ProfileHoverCardProps) {
  const triggerRef = useRef<HTMLSpanElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const openTimerRef = useRef<number | null>(null);
  const closeTimerRef = useRef<number | null>(null);

  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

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
    const boxHeight = popoverRef.current?.offsetHeight || Math.min(BOX_MAX_HEIGHT, vh - 24);

    // Place to the right of the hovered name; clamp inside viewport on narrow screens
    const preferredLeft = rect.right + GAP;
    const left =
      preferredLeft + width <= vw - 12
        ? preferredLeft
        : Math.max(12, vw - width - 12);

    // Center vertically ("in between") relative to the hovered name, clamped to viewport
    const triggerCenterY = (rect.top + rect.bottom) / 2;
    const halfH = boxHeight / 2;
    const top = Math.max(12 + halfH, Math.min(vh - 12 - halfH, triggerCenterY));

    setCoords({ top, left });
  }, []);

  const scheduleOpen = useCallback(() => {
    clearTimers();
    openTimerRef.current = window.setTimeout(() => {
      updatePosition();
      setOpen(true);
    }, 120);
  }, [clearTimers, updatePosition]);

  const scheduleClose = useCallback(() => {
    clearTimers();
    closeTimerRef.current = window.setTimeout(() => {
      setOpen(false);
    }, 220);
  }, [clearTimers]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onScrollOrResize = (e: Event) => {
      if (popoverRef.current && e.target instanceof Node && popoverRef.current.contains(e.target)) {
        return;
      }
      updatePosition();
    };
    window.addEventListener("resize", onScrollOrResize);
    window.addEventListener("scroll", onScrollOrResize, true);
    return () => {
      window.removeEventListener("resize", onScrollOrResize);
      window.removeEventListener("scroll", onScrollOrResize, true);
    };
  }, [open, updatePosition]);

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
            ref={popoverRef}
            onMouseEnter={clearTimers}
            onMouseLeave={scheduleClose}
            style={{
              position: "fixed",
              top: coords.top,
              left: coords.left,
              width: "min(400px, calc(100vw - 24px))",
              transform: "translateY(-50%)",
              zIndex: 60,
            }}
          >
            <ProfileSummaryBox
              userId={userId}
              initialName={initialUser?.name}
              initialHeadline={initialUser?.headline}
              initialLocation={initialUser?.location}
              initialAvatarColor={initialUser?.avatar_color}
              initialBio={initialUser?.bio}
              maxHeight={BOX_MAX_HEIGHT}
              onNameClick={() => {
                clearTimers();
                setOpen(false);
              }}
            />
          </div>,
          document.body
        )}
    </>
  );
}
