import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router-dom";
import {
  MapPin,
  Edit3,
  Save,
  X,
  Plus,
  Sparkles,
  BookOpen,
  Briefcase,
  GraduationCap,
  Award,
  Trash2,
  Users,
  MessageSquareQuote,
  ArrowUpRight,
  Languages,
} from "lucide-react";
import { apiFetch, formatRelativeDate } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";
import FormatBadge from "../components/FormatBadge";
import InteractionBadge from "../components/InteractionBadge";
import type {
  AchievementItem,
  AchievementKind,
  EducationItem,
  FeedbackItem,
  ProfileHostedPost,
  ProfileParticipatedPost,
  ProfileStats,
  User,
  WorkItem,
} from "../types";

const COLOR_OPTIONS = [
  "#C85A3A",
  "#3D6B5E",
  "#8E5572",
  "#3B5998",
  "#B5651D",
  "#4A6B82",
  "#6B5B95",
];

const ACHIEVEMENT_KINDS: AchievementKind[] = [
  "Achievement",
  "Award",
  "Certification",
  "Project",
  "Talk",
];

const FEEDBACK_TAGS = [
  "Deep Expertise",
  "Actionable Ideas",
  "Great Facilitator",
  "Clear Thinker",
  "Great Listener",
  "Well-Prepared",
];

const POST_STATUS_STYLES: Record<string, string> = {
  open: "bg-[#EBF3F1] text-[#2F5D50] dark:bg-[#1B2E29] dark:text-[#82C9B4]",
  matched: "bg-[#FEF6E6] text-[#9A6715] dark:bg-[#332714] dark:text-[#F0C06D]",
  closed: "bg-[#EFE9DE] text-[#6D6458] dark:bg-[#26221E] dark:text-[#A59B8E]",
};

const SUGGESTED_LANGUAGES = [
  "English",
  "Hindi",
  "Spanish",
  "French",
  "German",
  "Mandarin",
  "Japanese",
  "Arabic",
];

interface ProfileFormState {
  name: string;
  headline: string;
  location: string;
  bio: string;
  avatar_color: string;
  can_share: string[];
  want_to_learn: string[];
  preferred_languages: string[];
  work_experience: WorkItem[];
  education: EducationItem[];
  achievements: AchievementItem[];
}

export default function ProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user: currentUser, setUser: setCurrentUser } = useAuth();

  const targetId = id ? Number(id) : currentUser?.id;
  const isOwnProfile = !id || Number(id) === currentUser?.id;

  const [profile, setProfile] = useState<User | null>(null);
  const [stats, setStats] = useState<ProfileStats>({
    confirmed_dates: 0,
    total_posts: 0,
    open_posts: 0,
    participated_count: 0,
    avg_rating: null,
    feedback_count: 0,
  });
  const [hostedPosts, setHostedPosts] = useState<ProfileHostedPost[]>([]);
  const [participatedPosts, setParticipatedPosts] = useState<ProfileParticipatedPost[]>([]);
  const [feedbackList, setFeedbackList] = useState<FeedbackItem[]>([]);
  const [huddlePanelOpen, setHuddlePanelOpen] = useState(false);
  const [huddleTab, setHuddleTab] = useState<"hosted" | "participated">("hosted");

  const [selectedHuddle, setSelectedHuddle] = useState<{
    id: number;
    title: string;
    role: "hosted" | "participated";
    format: ProfileHostedPost["format"];
    status: string;
    hostName?: string;
  } | null>(null);
  const [fbTag, setFbTag] = useState("Deep Expertise");
  const [fbComment, setFbComment] = useState("");
  const [fbSubmitting, setFbSubmitting] = useState(false);
  const [fbError, setFbError] = useState("");

  const [loading, setLoading] = useState(true);

  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<ProfileFormState>({
    name: "",
    headline: "",
    location: "",
    bio: "",
    avatar_color: "#C85A3A",
    can_share: [],
    want_to_learn: [],
    preferred_languages: [],
    work_experience: [],
    education: [],
    achievements: [],
  });
  const [shareInput, setShareInput] = useState("");
  const [learnInput, setLearnInput] = useState("");
  const [languageInput, setLanguageInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const loadProfile = useCallback(async () => {
    if (!targetId) return;
    setLoading(true);
    setHuddlePanelOpen(false);
    setSelectedHuddle(null);
    setFbError("");
    try {
      const data = await apiFetch<{
        user: User;
        stats: ProfileStats;
        hosted_posts: ProfileHostedPost[];
        participated_posts: ProfileParticipatedPost[];
        feedback: FeedbackItem[];
      }>(`/users/${targetId}`);
      setProfile(data.user);
      setStats(
        data.stats || {
          confirmed_dates: 0,
          total_posts: 0,
          open_posts: 0,
          participated_count: 0,
          avg_rating: null,
          feedback_count: 0,
        }
      );
      setHostedPosts(data.hosted_posts || []);
      setParticipatedPosts(data.participated_posts || []);
      setFeedbackList(data.feedback || []);

      if (isOwnProfile) {
        setForm({
          name: data.user.name || "",
          headline: data.user.headline || "",
          location: data.user.location || "",
          bio: data.user.bio || "",
          avatar_color: data.user.avatar_color || "#C85A3A",
          can_share: data.user.can_share || [],
          want_to_learn: data.user.want_to_learn || [],
          preferred_languages: data.user.preferred_languages || [],
          work_experience: data.user.work_experience || [],
          education: data.user.education || [],
          achievements: data.user.achievements || [],
        });
      }
    } finally {
      setLoading(false);
    }
  }, [targetId, isOwnProfile]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const addTagTo = (
    field: "can_share" | "want_to_learn" | "preferred_languages",
    rawValue: string,
    resetFn: (val: string) => void
  ) => {
    const clean = rawValue.trim();
    if (!clean) return;
    if (form[field].some((t) => t.toLowerCase() === clean.toLowerCase())) return;
    setForm((prev) => ({ ...prev, [field]: [...prev[field], clean] }));
    resetFn("");
  };

  const removeTagFrom = (
    field: "can_share" | "want_to_learn" | "preferred_languages",
    tag: string
  ) => {
    setForm((prev) => ({
      ...prev,
      [field]: prev[field].filter((t) => t !== tag),
    }));
  };

  function updateListItem<K extends "work_experience" | "education" | "achievements">(
    field: K,
    itemId: string,
    patch: Partial<ProfileFormState[K][number]>
  ) {
    setForm((prev) => ({
      ...prev,
      [field]: prev[field].map((item) =>
        item.id === itemId ? { ...item, ...patch } : item
      ),
    }));
  }

  function removeListItem(
    field: "work_experience" | "education" | "achievements",
    itemId: string
  ) {
    setForm((prev) => ({
      ...prev,
      [field]: prev[field].filter((item) => item.id !== itemId),
    }));
  }

  const addWork = () => {
    setForm((prev) => ({
      ...prev,
      work_experience: [
        ...prev.work_experience,
        {
          id: `work-${Date.now()}`,
          role: "",
          organization: "",
          period: "",
          description: "",
        },
      ],
    }));
  };

  const addEducation = () => {
    setForm((prev) => ({
      ...prev,
      education: [
        ...prev.education,
        {
          id: `edu-${Date.now()}`,
          degree: "",
          institution: "",
          period: "",
          details: "",
        },
      ],
    }));
  };

  const addAchievement = () => {
    setForm((prev) => ({
      ...prev,
      achievements: [
        ...prev.achievements,
        {
          id: `ach-${Date.now()}`,
          kind: "Achievement",
          title: "",
          context: "",
          year: "",
        },
      ],
    }));
  };

  const toggleHuddleTab = (tab: "hosted" | "participated") => {
    if (huddlePanelOpen && huddleTab === tab) {
      setHuddlePanelOpen(false);
    } else {
      setHuddleTab(tab);
      setHuddlePanelOpen(true);
    }
  };

  const recomputeFeedbackStats = (list: FeedbackItem[]) => {
    setStats((prev) => ({ ...prev, feedback_count: list.length }));
  };

  const openFeedbackPopout = (huddle: {
    id: number;
    title: string;
    role: "hosted" | "participated";
    format: ProfileHostedPost["format"];
    status: string;
    hostName?: string;
  }) => {
    setFbError("");
    setFbComment("");
    setSelectedHuddle(huddle);
  };

  const handleFeedbackSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!targetId || !selectedHuddle) return;
    setFbError("");
    if (!fbComment.trim()) {
      setFbError("Please share a short note about how they performed.");
      return;
    }
    setFbSubmitting(true);
    try {
      const data = await apiFetch<{ feedback: FeedbackItem }>(`/users/${targetId}/feedback`, {
        method: "POST",
        body: JSON.stringify({
          post_id: selectedHuddle.id,
          highlight_tag: fbTag,
          comment: fbComment.trim(),
        }),
      });
      const nextList = [data.feedback, ...feedbackList];
      setFeedbackList(nextList);
      recomputeFeedbackStats(nextList);
      setFbComment("");
      setMessage("Feedback shared! Thanks for helping the community.");
    } catch (err) {
      setFbError(err instanceof Error ? err.message : "Failed to submit feedback.");
    } finally {
      setFbSubmitting(false);
    }
  };

  const handleDeleteFeedback = async (feedbackId: number) => {
    if (!targetId) return;
    try {
      await apiFetch(`/users/${targetId}/feedback/${feedbackId}`, {
        method: "DELETE",
      });
      const nextList = feedbackList.filter((f) => f.id !== feedbackId);
      setFeedbackList(nextList);
      recomputeFeedbackStats(nextList);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to delete feedback.");
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    try {
      const data = await apiFetch<{ user: User }>("/users/me", {
        method: "PUT",
        body: JSON.stringify(form),
      });
      setCurrentUser(data.user);
      setProfile(data.user);
      setForm({
        name: data.user.name || "",
        headline: data.user.headline || "",
        location: data.user.location || "",
        bio: data.user.bio || "",
        avatar_color: data.user.avatar_color || "#C85A3A",
        can_share: data.user.can_share || [],
        want_to_learn: data.user.want_to_learn || [],
        preferred_languages: data.user.preferred_languages || [],
        work_experience: data.user.work_experience || [],
        education: data.user.education || [],
        achievements: data.user.achievements || [],
      });
      setEditing(false);
      setMessage("Profile updated!");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Failed to save profile");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="h-64 rounded-2xl bg-[#F2ECE2] dark:bg-[#2B2621] animate-pulse" />;
  }

  if (!profile) {
    return (
      <div className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-10 text-center">
        <p className="font-display text-xl font-semibold">Profile not found</p>
      </div>
    );
  }

  const workList = profile.work_experience || [];
  const eduList = profile.education || [];
  const achList = profile.achievements || [];
  const hasAnyBackground = workList.length > 0 || eduList.length > 0 || achList.length > 0;

  const feedbackCountForPost = (postId: number) =>
    feedbackList.filter((f) => f.post_id === postId).length;

  const selectedHuddleFeedback = selectedHuddle
    ? feedbackList.filter((f) => f.post_id === selectedHuddle.id)
    : [];

  return (
    <div className="space-y-6">
      {message && (
        <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#EBF3F1] dark:bg-[#1B2E29] border border-[#CFE3DD] dark:border-[#2C4A42] text-[#2F5D50] dark:text-[#82C9B4] text-sm">
          <span>{message}</span>
          <button onClick={() => setMessage("")}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <section className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-6 sm:p-8 shadow-2xs">
        {!editing ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <Avatar name={profile.name} color={profile.avatar_color} size="xl" />
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
                    {profile.name}
                  </h1>
                  <p className="text-sm sm:text-base text-[#574F45] dark:text-[#C7BEB0] font-medium mt-0.5">
                    {profile.headline || "Curious Huddle Member"}
                  </p>
                  {profile.location && (
                    <p className="inline-flex items-center gap-1.5 text-xs text-[#7A7164] dark:text-[#A59B8E] mt-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      {profile.location}
                    </p>
                  )}
                </div>
              </div>

              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] hover:bg-[#FAF7F2] dark:hover:bg-[#26221E] text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] self-start"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Profile
                </button>
              )}
            </div>

            {profile.bio && (
              <p className="text-sm sm:text-[15px] text-[#3E3831] dark:text-[#D4CBC0] leading-relaxed max-w-2xl">
                {profile.bio}
              </p>
            )}

            <div className="space-y-4 py-4 border-y border-[#EFE9DE] dark:border-[#2C2722]">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="px-4 py-3 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25]">
                  <p className="text-2xl font-bold font-display text-[#1F1D1A] dark:text-[#F5EFE6]">
                    {stats.confirmed_dates}
                  </p>
                  <p className="text-xs text-[#6D6458] dark:text-[#A59B8E] mt-0.5">Knowledge Dates Agreed</p>
                </div>

                <button
                  type="button"
                  onClick={() => toggleHuddleTab("hosted")}
                  className={`group text-left px-4 py-3 rounded-xl border transition-all cursor-pointer ${
                    huddlePanelOpen && huddleTab === "hosted"
                      ? "bg-[#1F1D1A] border-[#1F1D1A] text-[#FAF7F2] dark:bg-[#F5EFE6] dark:border-[#F5EFE6] dark:text-[#181512] shadow-xs"
                      : "bg-[#FAF7F2] dark:bg-[#24201C] border-[#EAE2D6] dark:border-[#312B25] hover:border-[#1F1D1A]/35 dark:hover:border-[#F5EFE6]/35"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <p
                      className={`text-2xl font-bold font-display ${
                        huddlePanelOpen && huddleTab === "hosted"
                          ? "text-[#FAF7F2] dark:text-[#181512]"
                          : "text-[#1F1D1A] dark:text-[#F5EFE6]"
                      }`}
                    >
                      {stats.total_posts}
                    </p>
                    <span
                      className={`w-2 h-2 rounded-full transition-colors ${
                        huddlePanelOpen && huddleTab === "hosted"
                          ? "bg-[#E07A5F] dark:bg-[#C85A3A]"
                          : "bg-[#D9D0C3] dark:bg-[#4C4339] group-hover:bg-[#C85A3A]"
                      }`}
                    />
                  </div>
                  <p
                    className={`text-xs mt-0.5 ${
                      huddlePanelOpen && huddleTab === "hosted"
                        ? "text-[#D7CEC0] dark:text-[#574F45]"
                        : "text-[#6D6458] dark:text-[#A59B8E]"
                    }`}
                  >
                    Huddles Hosted
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => toggleHuddleTab("participated")}
                  className={`group text-left px-4 py-3 rounded-xl border transition-all cursor-pointer ${
                    huddlePanelOpen && huddleTab === "participated"
                      ? "bg-[#1F1D1A] border-[#1F1D1A] text-[#FAF7F2] dark:bg-[#F5EFE6] dark:border-[#F5EFE6] dark:text-[#181512] shadow-xs"
                      : "bg-[#FAF7F2] dark:bg-[#24201C] border-[#EAE2D6] dark:border-[#312B25] hover:border-[#1F1D1A]/35 dark:hover:border-[#F5EFE6]/35"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <p
                      className={`text-2xl font-bold font-display ${
                        huddlePanelOpen && huddleTab === "participated"
                          ? "text-[#FAF7F2] dark:text-[#181512]"
                          : "text-[#1F1D1A] dark:text-[#F5EFE6]"
                      }`}
                    >
                      {stats.participated_count}
                    </p>
                    <span
                      className={`w-2 h-2 rounded-full transition-colors ${
                        huddlePanelOpen && huddleTab === "participated"
                          ? "bg-[#6FB59F] dark:bg-[#2F5D50]"
                          : "bg-[#D9D0C3] dark:bg-[#4C4339] group-hover:bg-[#2F5D50]"
                      }`}
                    />
                  </div>
                  <p
                    className={`text-xs mt-0.5 ${
                      huddlePanelOpen && huddleTab === "participated"
                        ? "text-[#D7CEC0] dark:text-[#574F45]"
                        : "text-[#6D6458] dark:text-[#A59B8E]"
                    }`}
                  >
                    Huddles Participated
                  </p>
                </button>
              </div>

              {huddlePanelOpen && (
                <div className="rounded-2xl border border-[#E5DDD0] dark:border-[#312B25] bg-[#FAF7F2]/80 dark:bg-[#181512]/80 p-4 sm:p-5 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="inline-flex p-1 rounded-xl bg-[#EFE9DE] dark:bg-[#26221E]">
                      <button
                        type="button"
                        onClick={() => setHuddleTab("hosted")}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          huddleTab === "hosted"
                            ? "bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] shadow-2xs"
                            : "text-[#6D6458] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6]"
                        }`}
                      >
                        Hosted · {hostedPosts.length}
                      </button>
                      <button
                        type="button"
                        onClick={() => setHuddleTab("participated")}
                        className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          huddleTab === "participated"
                            ? "bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] shadow-2xs"
                            : "text-[#6D6458] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6]"
                        }`}
                      >
                        Participated · {participatedPosts.length}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => setHuddlePanelOpen(false)}
                      aria-label="Close huddles list"
                      className="p-1.5 rounded-lg text-[#7A7164] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6] hover:bg-[#EFE9DE] dark:hover:bg-[#26221E] transition-colors"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {huddleTab === "hosted" ? (
                    hostedPosts.length === 0 ? (
                      <p className="text-sm text-[#7A7164] dark:text-[#A59B8E] py-2">
                        {profile.name.split(" ")[0]} hasn&apos;t hosted any Huddles yet.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {hostedPosts.map((p) => {
                          const fbCount = feedbackCountForPost(p.id);
                          return (
                            <div
                              key={p.id}
                              onClick={() =>
                                openFeedbackPopout({
                                  id: p.id,
                                  title: p.title,
                                  role: "hosted",
                                  format: p.format,
                                  status: p.status,
                                })
                              }
                              className="group p-4 rounded-xl border border-[#E6DED0] dark:border-[#312B25] bg-white dark:bg-[#24201C] hover:border-[#1F1D1A]/30 dark:hover:border-[#E89275]/45 hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between gap-3"
                            >
                              <div className="space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${
                                        POST_STATUS_STYLES[p.status] ||
                                        "bg-[#EFE9DE] text-[#6D6458] dark:bg-[#26221E] dark:text-[#A59B8E]"
                                      }`}
                                    >
                                      {p.status}
                                    </span>
                                    <InteractionBadge type={p.interaction_type} />
                                    <FormatBadge format={p.format} />
                                  </div>
                                  <span className="inline-flex items-center gap-1 text-[11px] text-[#7A7164] dark:text-[#A59B8E]">
                                    <Users className="w-3 h-3" />
                                    {p.participant_count}
                                  </span>
                                </div>

                                <h3 className="font-display text-base font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] leading-snug group-hover:text-[#C85A3A] dark:group-hover:text-[#E89275] transition-colors">
                                  {p.title}
                                </h3>
                                <p className="text-xs text-[#6D6458] dark:text-[#A59B8E] line-clamp-2 leading-relaxed">
                                  {p.description}
                                </p>
                              </div>

                              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F3EDE3] dark:border-[#312B25]">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6D6458] dark:text-[#A59B8E] group-hover:text-[#1F1D1A] dark:group-hover:text-[#F5EFE6] transition-colors">
                                  <MessageSquareQuote className="w-3.5 h-3.5 text-[#C85A3A] dark:text-[#E89275]" />
                                  {fbCount > 0
                                    ? `${fbCount} feedback ${fbCount === 1 ? "note" : "notes"}`
                                    : "Feedback"}
                                </span>

                                {isOwnProfile ? (
                                  <Link
                                    to="/my-huddles"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] hover:text-[#C85A3A] dark:hover:text-[#E89275]"
                                  >
                                    Manage
                                    <ArrowUpRight className="w-3 h-3" />
                                  </Link>
                                ) : p.status === "open" ? (
                                  <Link
                                    to="/feed"
                                    onClick={(e) => e.stopPropagation()}
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] hover:text-[#C85A3A] dark:hover:text-[#E89275]"
                                  >
                                    In Feed
                                    <ArrowUpRight className="w-3 h-3" />
                                  </Link>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )
                  ) : participatedPosts.length === 0 ? (
                    <p className="text-sm text-[#7A7164] dark:text-[#A59B8E] py-2">
                      {profile.name.split(" ")[0]} hasn&apos;t joined any Huddles as a participant yet.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {participatedPosts.map((p) => {
                        const fbCount = feedbackCountForPost(p.id);
                        return (
                          <div
                            key={p.id}
                            onClick={() =>
                              openFeedbackPopout({
                                id: p.id,
                                title: p.title,
                                role: "participated",
                                format: p.format,
                                status: p.status,
                                hostName: p.host.name,
                              })
                            }
                            className="group p-4 rounded-xl border border-[#E6DED0] dark:border-[#312B25] bg-white dark:bg-[#24201C] hover:border-[#2F5D50]/45 dark:hover:border-[#7EC4B0]/45 hover:shadow-xs transition-all cursor-pointer flex flex-col justify-between gap-3"
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${
                                      POST_STATUS_STYLES[p.status] ||
                                      "bg-[#EFE9DE] text-[#6D6458] dark:bg-[#26221E] dark:text-[#A59B8E]"
                                    }`}
                                  >
                                    {p.status}
                                  </span>
                                  <InteractionBadge type={p.interaction_type} />
                                  <FormatBadge format={p.format} />
                                </div>
                                {p.date_status && (
                                  <span className="text-[11px] font-medium text-[#2F5D50] dark:text-[#7EC4B0] capitalize">
                                    Date {p.date_status}
                                  </span>
                                )}
                              </div>

                              <h3 className="font-display text-base font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] leading-snug group-hover:text-[#2F5D50] dark:group-hover:text-[#7EC4B0] transition-colors">
                                {p.title}
                              </h3>
                              <p className="text-xs text-[#6D6458] dark:text-[#A59B8E] line-clamp-2 leading-relaxed">
                                {p.description}
                              </p>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F3EDE3] dark:border-[#312B25]">
                              <div className="flex items-center gap-2 min-w-0">
                                <Avatar
                                  name={p.host.name}
                                  color={p.host.avatar_color}
                                  size="xs"
                                />
                                <Link
                                  to={`/profile/${p.host.id}`}
                                  onClick={(e) => e.stopPropagation()}
                                  className="text-[11px] text-[#574F45] dark:text-[#C7BEB0] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6] truncate"
                                >
                                  by <span className="font-semibold">{p.host.name}</span>
                                </Link>
                              </div>

                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#2F5D50] dark:text-[#7EC4B0] shrink-0">
                                <MessageSquareQuote className="w-3.5 h-3.5" />
                                {fbCount > 0 ? `${fbCount} note${fbCount === 1 ? "" : "s"}` : "Feedback"}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E] mb-2.5 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#C85A3A] dark:text-[#E89275]" />
                  Happy to Share
                </h2>
                {profile.can_share?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {profile.can_share.map((t) => (
                      <span
                        key={t}
                        className="px-3 py-1 rounded-full bg-[#FDF1EC] dark:bg-[#3A231C] border border-[#F6D6C9] dark:border-[#5C3529] text-xs font-medium text-[#B34B2D] dark:text-[#F2A88F]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#8C8275] dark:text-[#8F8578] italic">No topics listed yet.</p>
                )}
              </div>

              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E] mb-2.5 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#2F5D50] dark:text-[#7EC4B0]" />
                  Curious to Learn
                </h2>
                {profile.want_to_learn?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {profile.want_to_learn.map((t) => (
                      <span
                        key={t}
                        className="px-3 py-1 rounded-full bg-[#EBF3F1] dark:bg-[#1B2E29] border border-[#CFE3DD] dark:border-[#2C4A42] text-xs font-medium text-[#2F5D50] dark:text-[#82C9B4]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#8C8275] dark:text-[#8F8578] italic">No curiosities listed yet.</p>
                )}
              </div>
            </div>

            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E] mb-2.5 flex items-center gap-1.5">
                <Languages className="w-3.5 h-3.5 text-[#C85A3A] dark:text-[#E89275]" />
                Preferred Languages
              </h2>
              {(profile.preferred_languages || []).length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {(profile.preferred_languages || []).map((lang) => (
                    <span
                      key={lang}
                      className="px-3 py-1 rounded-full bg-[#F5F1EA] dark:bg-[#26221E] border border-[#E4DDD0] dark:border-[#3A332C] text-xs font-medium text-[#5B5246] dark:text-[#D4CBC0]"
                    >
                      {lang}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#8C8275] dark:text-[#8F8578] italic">
                  No preferred languages listed yet.
                </p>
              )}
            </div>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold">Edit Your Profile</h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="text-xs font-semibold text-[#7A7164] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6]"
              >
                Cancel
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-2">
                Avatar Color
              </label>
              <div className="flex items-center gap-2.5">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, avatar_color: c }))}
                    className={`w-8 h-8 rounded-full transition-transform ${
                      form.avatar_color === c ? "ring-2 ring-offset-2 ring-[#1F1D1A] dark:ring-[#F5EFE6] dark:ring-offset-[#1C1916] scale-110" : ""
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                  City / Remote
                </label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                Headline
              </label>
              <input
                type="text"
                value={form.headline}
                onChange={(e) => setForm((p) => ({ ...p, headline: e.target.value }))}
                placeholder="What do you do or obsess over?"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                Bio
              </label>
              <textarea
                rows={3}
                value={form.bio}
                onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
                placeholder="Tell folks what kind of conversations energize you..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm"
              />
            </div>

            {/* Interests Tags */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                  Happy to Share
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={shareInput}
                    onChange={(e) => setShareInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTagTo("can_share", shareInput, setShareInput);
                      }
                    }}
                    placeholder="Add topic..."
                    className="flex-1 px-3 py-2 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => addTagTo("can_share", shareInput, setShareInput)}
                    className="px-2.5 py-2 rounded-xl bg-[#F3EDE3] dark:bg-[#26221E] text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {form.can_share.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FDF1EC] dark:bg-[#3A231C] text-[#B34B2D] dark:text-[#F2A88F] text-xs"
                    >
                      {t}
                      <button type="button" onClick={() => removeTagFrom("can_share", t)}>
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                  Curious to Learn
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={learnInput}
                    onChange={(e) => setLearnInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addTagTo("want_to_learn", learnInput, setLearnInput);
                      }
                    }}
                    placeholder="Add curiosity..."
                    className="flex-1 px-3 py-2 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => addTagTo("want_to_learn", learnInput, setLearnInput)}
                    className="px-2.5 py-2 rounded-xl bg-[#F3EDE3] dark:bg-[#26221E] text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {form.want_to_learn.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EBF3F1] dark:bg-[#1B2E29] text-[#2F5D50] dark:text-[#82C9B4] text-xs"
                    >
                      {t}
                      <button type="button" onClick={() => removeTagFrom("want_to_learn", t)}>
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Preferred Languages */}
            <div className="space-y-2.5">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] flex items-center gap-1.5">
                <Languages className="w-3.5 h-3.5 text-[#C85A3A] dark:text-[#E89275]" />
                Preferred Languages
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={languageInput}
                  onChange={(e) => setLanguageInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addTagTo("preferred_languages", languageInput, setLanguageInput);
                    }
                  }}
                  placeholder="Add language (e.g. English, Hindi)..."
                  className="flex-1 px-3 py-2 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                />
                <button
                  type="button"
                  onClick={() =>
                    addTagTo("preferred_languages", languageInput, setLanguageInput)
                  }
                  className="px-2.5 py-2 rounded-xl bg-[#F3EDE3] dark:bg-[#26221E] text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
              {form.preferred_languages.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {form.preferred_languages.map((lang) => (
                    <span
                      key={lang}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1F1D1A] dark:bg-[#F5EFE6] text-white dark:text-[#181512] text-xs font-medium"
                    >
                      {lang}
                      <button
                        type="button"
                        onClick={() => removeTagFrom("preferred_languages", lang)}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
              <div className="flex flex-wrap gap-1.5">
                {SUGGESTED_LANGUAGES.filter(
                  (sl) =>
                    !form.preferred_languages.some((l) => l.toLowerCase() === sl.toLowerCase())
                ).map((sl) => (
                  <button
                    key={sl}
                    type="button"
                    onClick={() => addTagTo("preferred_languages", sl, setLanguageInput)}
                    className="px-2.5 py-1 rounded-full bg-[#FAF7F2] dark:bg-[#24201C] border border-[#E5DDD0] dark:border-[#312B25] hover:border-[#C85A3A] dark:hover:border-[#E89275] text-xs text-[#6D6458] dark:text-[#A59B8E] transition-colors"
                  >
                    + {sl}
                  </button>
                ))}
              </div>
            </div>

            {/* Working / Experience Editor */}
            <div className="pt-4 border-t border-[#EFE9DE] dark:border-[#2C2722] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-[#C85A3A] dark:text-[#E89275]" />
                  Working / Experience
                </h3>
                <button
                  type="button"
                  onClick={addWork}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3EDE3] dark:bg-[#26221E] hover:bg-[#E7DFD1] dark:hover:bg-[#302A24] text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Role
                </button>
              </div>
              {form.work_experience.length === 0 && (
                <p className="text-xs text-[#8C8275] dark:text-[#8F8578] italic">No work roles added yet.</p>
              )}
              <div className="space-y-3">
                {form.work_experience.map((w) => (
                  <div
                    key={w.id}
                    className="p-3.5 rounded-xl border border-[#E5DDD0] dark:border-[#312B25] bg-[#FAF7F2] dark:bg-[#24201C] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
                        <input
                          type="text"
                          value={w.role}
                          onChange={(e) =>
                            updateListItem("work_experience", w.id, { role: e.target.value })
                          }
                          placeholder="Role (e.g. Product Designer)"
                          className="px-3 py-2 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                        />
                        <input
                          type="text"
                          value={w.organization}
                          onChange={(e) =>
                            updateListItem("work_experience", w.id, {
                              organization: e.target.value,
                            })
                          }
                          placeholder="Company / Team"
                          className="px-3 py-2 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                        />
                        <input
                          type="text"
                          value={w.period}
                          onChange={(e) =>
                            updateListItem("work_experience", w.id, { period: e.target.value })
                          }
                          placeholder="Period (e.g. 2023 – Present)"
                          className="px-3 py-2 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeListItem("work_experience", w.id)}
                        title="Remove role"
                        className="p-1.5 rounded-lg text-[#8C8275] dark:text-[#8F8578] hover:text-[#B34B2D] dark:hover:text-[#F2A88F] hover:bg-[#FDF1EC] dark:hover:bg-[#3A231C]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={w.description || ""}
                      onChange={(e) =>
                        updateListItem("work_experience", w.id, { description: e.target.value })
                      }
                      placeholder="Short note on what you work on (optional)"
                      className="w-full px-3 py-2 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Education Editor */}
            <div className="pt-4 border-t border-[#EFE9DE] dark:border-[#2C2722] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[#2F5D50] dark:text-[#7EC4B0]" />
                  Education
                </h3>
                <button
                  type="button"
                  onClick={addEducation}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3EDE3] dark:bg-[#26221E] hover:bg-[#E7DFD1] dark:hover:bg-[#302A24] text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Education
                </button>
              </div>
              {form.education.length === 0 && (
                <p className="text-xs text-[#8C8275] dark:text-[#8F8578] italic">No education entries added yet.</p>
              )}
              <div className="space-y-3">
                {form.education.map((ed) => (
                  <div
                    key={ed.id}
                    className="p-3.5 rounded-xl border border-[#E5DDD0] dark:border-[#312B25] bg-[#FAF7F2] dark:bg-[#24201C] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 flex-1">
                        <input
                          type="text"
                          value={ed.degree}
                          onChange={(e) =>
                            updateListItem("education", ed.id, { degree: e.target.value })
                          }
                          placeholder="Degree / Program"
                          className="px-3 py-2 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                        />
                        <input
                          type="text"
                          value={ed.institution}
                          onChange={(e) =>
                            updateListItem("education", ed.id, { institution: e.target.value })
                          }
                          placeholder="University / School"
                          className="px-3 py-2 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                        />
                        <input
                          type="text"
                          value={ed.period}
                          onChange={(e) =>
                            updateListItem("education", ed.id, { period: e.target.value })
                          }
                          placeholder="Years (e.g. 2018 – 2022)"
                          className="px-3 py-2 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeListItem("education", ed.id)}
                        title="Remove education"
                        className="p-1.5 rounded-lg text-[#8C8275] dark:text-[#8F8578] hover:text-[#B34B2D] dark:hover:text-[#F2A88F] hover:bg-[#FDF1EC] dark:hover:bg-[#3A231C]"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={ed.details || ""}
                      onChange={(e) =>
                        updateListItem("education", ed.id, { details: e.target.value })
                      }
                      placeholder="Focus area, clubs, or honors (optional)"
                      className="w-full px-3 py-2 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Achievements & Milestones Editor */}
            <div className="pt-4 border-t border-[#EFE9DE] dark:border-[#2C2722] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-[#B5651D] dark:text-[#E5A05D]" />
                  Achievements, Certifications & Projects
                </h3>
                <button
                  type="button"
                  onClick={addAchievement}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3EDE3] dark:bg-[#26221E] hover:bg-[#E7DFD1] dark:hover:bg-[#302A24] text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Milestone
                </button>
              </div>
              {form.achievements.length === 0 && (
                <p className="text-xs text-[#8C8275] dark:text-[#8F8578] italic">
                  No achievements, certifications, talks, or side projects added yet.
                </p>
              )}
              <div className="space-y-3">
                {form.achievements.map((ach) => (
                  <div
                    key={ach.id}
                    className="p-3.5 rounded-xl border border-[#E5DDD0] dark:border-[#312B25] bg-[#FAF7F2] dark:bg-[#24201C] flex items-start justify-between gap-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 flex-1">
                      <select
                        value={ach.kind}
                        onChange={(e) =>
                          updateListItem("achievements", ach.id, {
                            kind: e.target.value as AchievementKind,
                          })
                        }
                        className="sm:col-span-3 px-2.5 py-2 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] text-xs"
                      >
                        {ACHIEVEMENT_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={ach.title}
                        onChange={(e) =>
                          updateListItem("achievements", ach.id, { title: e.target.value })
                        }
                        placeholder="Title (e.g. Published OSS Tool)"
                        className="sm:col-span-5 px-3 py-2 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                      />
                      <input
                        type="text"
                        value={ach.context || ""}
                        onChange={(e) =>
                          updateListItem("achievements", ach.id, { context: e.target.value })
                        }
                        placeholder="Issuer / Event (optional)"
                        className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                      />
                      <input
                        type="text"
                        value={ach.year || ""}
                        onChange={(e) =>
                          updateListItem("achievements", ach.id, { year: e.target.value })
                        }
                        placeholder="Year"
                        className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeListItem("achievements", ach.id)}
                      title="Remove milestone"
                      className="p-1.5 rounded-lg text-[#8C8275] dark:text-[#8F8578] hover:text-[#B34B2D] dark:hover:text-[#F2A88F] hover:bg-[#FDF1EC] dark:hover:bg-[#3A231C]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C85A3A] hover:bg-[#B24D30] text-white text-sm font-semibold"
              >
                <Save className="w-4 h-4" />
                {saving ? "Saving..." : "Save Profile"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Background: Work, Education & Achievements */}
      {!editing && (
        <section className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-6 shadow-2xs space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold">Background & Highlights</h2>
            {isOwnProfile && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="text-xs font-semibold text-[#C85A3A] dark:text-[#E89275] hover:underline"
              >
                + Add / Edit
              </button>
            )}
          </div>

          {!hasAnyBackground ? (
            <div className="p-5 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-[#6D6458] dark:text-[#A59B8E]">
                {isOwnProfile
                  ? "Add where you're working, your education, or achievements & projects so folks know your story."
                  : "No work, education, or achievements listed yet."}
              </p>
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#1F1D1A] dark:bg-[#F5EFE6] text-white dark:text-[#181512] text-xs font-semibold shrink-0 self-start"
                >
                  Add Background
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Working / Experience */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E] flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-[#C85A3A] dark:text-[#E89275]" />
                  Working
                </h3>
                {workList.length === 0 ? (
                  <p className="text-xs text-[#8C8275] dark:text-[#8F8578] italic">Not listed yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {workList.map((w) => (
                      <div
                        key={w.id}
                        className="p-3.5 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] space-y-1"
                      >
                        <p className="text-sm font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">{w.role}</p>
                        <p className="text-xs font-medium text-[#574F45] dark:text-[#C7BEB0]">
                          {w.organization}
                          {w.period ? ` · ${w.period}` : ""}
                        </p>
                        {w.description && (
                          <p className="text-xs text-[#6D6458] dark:text-[#A59B8E] leading-relaxed pt-0.5">
                            {w.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Education */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E] flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[#2F5D50] dark:text-[#7EC4B0]" />
                  Education
                </h3>
                {eduList.length === 0 ? (
                  <p className="text-xs text-[#8C8275] dark:text-[#8F8578] italic">Not listed yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {eduList.map((ed) => (
                      <div
                        key={ed.id}
                        className="p-3.5 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] space-y-1"
                      >
                        <p className="text-sm font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">{ed.degree}</p>
                        <p className="text-xs font-medium text-[#574F45] dark:text-[#C7BEB0]">
                          {ed.institution}
                          {ed.period ? ` · ${ed.period}` : ""}
                        </p>
                        {ed.details && (
                          <p className="text-xs text-[#6D6458] dark:text-[#A59B8E] leading-relaxed pt-0.5">
                            {ed.details}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Achievements & Milestones */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E] flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-[#B5651D] dark:text-[#E5A05D]" />
                  Achievements & More
                </h3>
                {achList.length === 0 ? (
                  <p className="text-xs text-[#8C8275] dark:text-[#8F8578] italic">Not listed yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {achList.map((a) => (
                      <div
                        key={a.id}
                        className="p-3.5 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-[#EFE9DE] dark:bg-[#2B2621] text-[10px] font-semibold uppercase tracking-wide text-[#5B5246] dark:text-[#C7BEB0]">
                            {a.kind}
                          </span>
                          {a.year && <span className="text-[11px] text-[#7A7164] dark:text-[#A59B8E]">{a.year}</span>}
                        </div>
                        <p className="text-sm font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] leading-snug">
                          {a.title}
                        </p>
                        {a.context && <p className="text-xs text-[#6D6458] dark:text-[#A59B8E]">{a.context}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Feedback Pop-out Modal when visiting a Huddle */}
      {selectedHuddle && (
        <div
          onClick={() => setSelectedHuddle(null)}
          className="fixed inset-0 z-50 bg-[#1F1D1A]/35 dark:bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-2xl bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] shadow-xl p-6 space-y-5"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full bg-[#EFE9DE] dark:bg-[#26221E] text-[10px] font-semibold uppercase tracking-wide text-[#5B5246] dark:text-[#C7BEB0]">
                    {selectedHuddle.role === "hosted" ? "Hosted Idea" : "Participated"}
                  </span>
                  <FormatBadge format={selectedHuddle.format} />
                  {selectedHuddle.hostName && (
                    <span className="text-[11px] text-[#7A7164] dark:text-[#A59B8E]">
                      Hosted by {selectedHuddle.hostName}
                    </span>
                  )}
                </div>
                <h3 className="font-display text-xl font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] leading-snug">
                  {selectedHuddle.title}
                </h3>
                <p className="text-xs text-[#7A7164] dark:text-[#A59B8E]">
                  How {profile.name.split(" ")[0]} performed in this Huddle
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedHuddle(null)}
                aria-label="Close feedback pop-out"
                className="p-1.5 rounded-lg text-[#7A7164] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6] hover:bg-[#FAF7F2] dark:hover:bg-[#26221E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {selectedHuddleFeedback.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] text-xs text-[#7A7164] dark:text-[#A59B8E]">
                No peer feedback recorded for this Huddle yet.
              </div>
            ) : (
              <div className="space-y-3">
                {selectedHuddleFeedback.map((fb) => (
                  <div
                    key={fb.id}
                    className="p-4 rounded-xl bg-[#FAF7F2] dark:bg-[#24201C] border border-[#EAE2D6] dark:border-[#312B25] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/profile/${fb.reviewer.id}`}
                        onClick={() => setSelectedHuddle(null)}
                        className="flex items-center gap-2.5 min-w-0 group"
                      >
                        <Avatar
                          name={fb.reviewer.name}
                          color={fb.reviewer.avatar_color}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] truncate group-hover:text-[#C85A3A] dark:group-hover:text-[#E89275]">
                            {fb.reviewer.name}
                          </p>
                          <p className="text-[11px] text-[#7A7164] dark:text-[#A59B8E] truncate">
                            {fb.reviewer.headline || "Huddle Member"}
                          </p>
                        </div>
                      </Link>

                      <div className="flex items-center gap-2 shrink-0">
                        {fb.highlight_tag && (
                          <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-[#1C1916] border border-[#E2D9CA] dark:border-[#3A332C] text-[11px] font-medium text-[#4C453B] dark:text-[#D4CBC0]">
                            {fb.highlight_tag}
                          </span>
                        )}
                        {currentUser?.id === fb.reviewer_id && (
                          <button
                            type="button"
                            onClick={() => handleDeleteFeedback(fb.id)}
                            title="Delete your feedback"
                            className="p-1 rounded-lg text-[#8C8275] dark:text-[#8F8578] hover:text-[#B34B2D] dark:hover:text-[#F2A88F] hover:bg-[#FDF1EC] dark:hover:bg-[#3A231C]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <p className="text-xs sm:text-[13px] text-[#3E3831] dark:text-[#D4CBC0] leading-relaxed">
                      &ldquo;{fb.comment}&rdquo;
                    </p>
                    <p className="text-[11px] text-[#8C8275] dark:text-[#8F8578]">
                      {formatRelativeDate(fb.created_at)}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {!isOwnProfile && currentUser && (
              <form
                onSubmit={handleFeedbackSubmit}
                className="pt-4 border-t border-[#EFE9DE] dark:border-[#2C2722] space-y-3"
              >
                <p className="text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E]">
                  Add Feedback on This Huddle
                </p>

                {fbError && (
                  <p className="text-xs font-medium text-[#B34B2D] dark:text-[#F2A88F] bg-[#FDF1EC] dark:bg-[#3A231C] border border-[#F6D6C9] dark:border-[#5C3529] px-3 py-2 rounded-lg">
                    {fbError}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {FEEDBACK_TAGS.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setFbTag(tag === fbTag ? "" : tag)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors ${
                        fbTag === tag
                          ? "bg-[#1F1D1A] text-white border-[#1F1D1A] dark:bg-[#F5EFE6] dark:text-[#181512] dark:border-[#F5EFE6]"
                          : "bg-white dark:bg-[#24201C] text-[#574F45] dark:text-[#C7BEB0] border-[#DED6C8] dark:border-[#3A332C] hover:border-[#1F1D1A] dark:hover:border-[#F5EFE6]"
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={2}
                  required
                  value={fbComment}
                  onChange={(e) => setFbComment(e.target.value)}
                  placeholder={`Share how ${profile.name.split(" ")[0]} contributed in this session...`}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm"
                />

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={fbSubmitting}
                    className="px-4 py-2 rounded-xl bg-[#1F1D1A] hover:bg-[#332F2A] dark:bg-[#F5EFE6] dark:hover:bg-[#E7DFD2] text-white dark:text-[#181512] text-xs font-semibold disabled:opacity-60"
                  >
                    {fbSubmitting ? "Saving..." : "Post Feedback"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
