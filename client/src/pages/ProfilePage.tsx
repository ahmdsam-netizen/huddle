import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  MapPin,
  CalendarCheck,
  Edit3,
  Save,
  X,
  Plus,
  Sparkles,
  BookOpen,
  MessageCircle,
  Clock,
  Briefcase,
  GraduationCap,
  Award,
  Trash2,
} from "lucide-react";
import { apiFetch, formatDateTime } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";
import FormatBadge from "../components/FormatBadge";
import type {
  AchievementItem,
  AchievementKind,
  EducationItem,
  KnowledgeDateSummary,
  Post,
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

interface ProfileFormState {
  name: string;
  headline: string;
  location: string;
  bio: string;
  avatar_color: string;
  can_share: string[];
  want_to_learn: string[];
  work_experience: WorkItem[];
  education: EducationItem[];
  achievements: AchievementItem[];
}

export default function ProfilePage() {
  const { id } = useParams<{ id: string }>();
  const { user: currentUser, setUser: setCurrentUser } = useAuth();
  const navigate = useNavigate();

  const targetId = id ? Number(id) : currentUser?.id;
  const isOwnProfile = !id || Number(id) === currentUser?.id;

  const [profile, setProfile] = useState<User | null>(null);
  const [stats, setStats] = useState({ confirmed_dates: 0, total_posts: 0 });
  const [posts, setPosts] = useState<Post[]>([]);
  const [myDates, setMyDates] = useState<KnowledgeDateSummary[]>([]);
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
    work_experience: [],
    education: [],
    achievements: [],
  });
  const [shareInput, setShareInput] = useState("");
  const [learnInput, setLearnInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  const loadProfile = useCallback(async () => {
    if (!targetId) return;
    setLoading(true);
    try {
      const data = await apiFetch<{
        user: User;
        stats: { confirmed_dates: number; total_posts: number };
        posts: Post[];
      }>(`/users/${targetId}`);
      setProfile(data.user);
      setStats(data.stats || { confirmed_dates: 0, total_posts: 0 });
      setPosts(data.posts || []);

      if (isOwnProfile) {
        setForm({
          name: data.user.name || "",
          headline: data.user.headline || "",
          location: data.user.location || "",
          bio: data.user.bio || "",
          avatar_color: data.user.avatar_color || "#C85A3A",
          can_share: data.user.can_share || [],
          want_to_learn: data.user.want_to_learn || [],
          work_experience: data.user.work_experience || [],
          education: data.user.education || [],
          achievements: data.user.achievements || [],
        });
        const datesRes = await apiFetch<{ dates: KnowledgeDateSummary[] }>("/users/me/dates");
        setMyDates(datesRes.dates || []);
      }
    } finally {
      setLoading(false);
    }
  }, [targetId, isOwnProfile]);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  const addTagTo = (
    field: "can_share" | "want_to_learn",
    rawValue: string,
    resetFn: (val: string) => void
  ) => {
    const clean = rawValue.trim();
    if (!clean) return;
    if (form[field].some((t) => t.toLowerCase() === clean.toLowerCase())) return;
    setForm((prev) => ({ ...prev, [field]: [...prev[field], clean] }));
    resetFn("");
  };

  const removeTagFrom = (field: "can_share" | "want_to_learn", tag: string) => {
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
    return <div className="h-64 rounded-2xl bg-[#F2ECE2] animate-pulse" />;
  }

  if (!profile) {
    return (
      <div className="bg-[#FFFDF9] border border-[#E8E1D5] rounded-2xl p-10 text-center">
        <p className="font-display text-xl font-semibold">Profile not found</p>
      </div>
    );
  }

  const workList = profile.work_experience || [];
  const eduList = profile.education || [];
  const achList = profile.achievements || [];
  const hasAnyBackground = workList.length > 0 || eduList.length > 0 || achList.length > 0;

  return (
    <div className="space-y-6">
      {message && (
        <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-[#EBF3F1] border border-[#CFE3DD] text-[#2F5D50] text-sm">
          <span>{message}</span>
          <button onClick={() => setMessage("")}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <section className="bg-[#FFFDF9] border border-[#E8E1D5] rounded-2xl p-6 sm:p-8 shadow-2xs">
        {!editing ? (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <Avatar name={profile.name} color={profile.avatar_color} size="xl" />
                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1F1D1A]">
                    {profile.name}
                  </h1>
                  <p className="text-sm sm:text-base text-[#574F45] font-medium mt-0.5">
                    {profile.headline || "Curious Huddle Member"}
                  </p>
                  {profile.location && (
                    <p className="inline-flex items-center gap-1.5 text-xs text-[#7A7164] mt-1.5">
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
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#DED6C8] hover:bg-[#FAF7F2] text-xs font-semibold text-[#1F1D1A] self-start"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Edit Profile
                </button>
              )}
            </div>

            {profile.bio && (
              <p className="text-sm sm:text-[15px] text-[#3E3831] leading-relaxed max-w-2xl">
                {profile.bio}
              </p>
            )}

            <div className="flex flex-wrap gap-4 py-4 border-y border-[#EFE9DE]">
              <div className="px-4 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6]">
                <p className="text-xl font-bold font-display text-[#1F1D1A]">
                  {stats.confirmed_dates}
                </p>
                <p className="text-xs text-[#6D6458]">Knowledge Dates Agreed</p>
              </div>
              <div className="px-4 py-2.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6]">
                <p className="text-xl font-bold font-display text-[#1F1D1A]">
                  {stats.total_posts}
                </p>
                <p className="text-xs text-[#6D6458]">Huddles Hosted</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] mb-2.5 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-[#C85A3A]" />
                  Happy to Share
                </h2>
                {profile.can_share?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {profile.can_share.map((t) => (
                      <span
                        key={t}
                        className="px-3 py-1 rounded-full bg-[#FDF1EC] border border-[#F6D6C9] text-xs font-medium text-[#B34B2D]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#8C8275] italic">No topics listed yet.</p>
                )}
              </div>

              <div>
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] mb-2.5 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#2F5D50]" />
                  Curious to Learn
                </h2>
                {profile.want_to_learn?.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {profile.want_to_learn.map((t) => (
                      <span
                        key={t}
                        className="px-3 py-1 rounded-full bg-[#EBF3F1] border border-[#CFE3DD] text-xs font-medium text-[#2F5D50]"
                      >
                        {t}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-[#8C8275] italic">No curiosities listed yet.</p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSave} className="space-y-6">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold">Edit Your Profile</h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="text-xs font-semibold text-[#7A7164] hover:text-[#1F1D1A]"
              >
                Cancel
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-2">
                Avatar Color
              </label>
              <div className="flex items-center gap-2.5">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm((p) => ({ ...p, avatar_color: c }))}
                    className={`w-8 h-8 rounded-full transition-transform ${
                      form.avatar_color === c ? "ring-2 ring-offset-2 ring-[#1F1D1A] scale-110" : ""
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                  Name
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] bg-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                  City / Remote
                </label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm((p) => ({ ...p, location: e.target.value }))}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] bg-white text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                Headline
              </label>
              <input
                type="text"
                value={form.headline}
                onChange={(e) => setForm((p) => ({ ...p, headline: e.target.value }))}
                placeholder="What do you do or obsess over?"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] bg-white text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                Bio
              </label>
              <textarea
                rows={3}
                value={form.bio}
                onChange={(e) => setForm((p) => ({ ...p, bio: e.target.value }))}
                placeholder="Tell folks what kind of conversations energize you..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] bg-white text-sm"
              />
            </div>

            {/* Interests Tags */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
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
                    className="flex-1 px-3 py-2 rounded-xl border border-[#DED6C8] bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => addTagTo("can_share", shareInput, setShareInput)}
                    className="px-2.5 py-2 rounded-xl bg-[#F3EDE3] text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {form.can_share.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FDF1EC] text-[#B34B2D] text-xs"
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
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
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
                    className="flex-1 px-3 py-2 rounded-xl border border-[#DED6C8] bg-white text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => addTagTo("want_to_learn", learnInput, setLearnInput)}
                    className="px-2.5 py-2 rounded-xl bg-[#F3EDE3] text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {form.want_to_learn.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#EBF3F1] text-[#2F5D50] text-xs"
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

            {/* Working / Experience Editor */}
            <div className="pt-4 border-t border-[#EFE9DE] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6D6458] flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-[#C85A3A]" />
                  Working / Experience
                </h3>
                <button
                  type="button"
                  onClick={addWork}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DFD1] text-xs font-semibold text-[#1F1D1A]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Role
                </button>
              </div>
              {form.work_experience.length === 0 && (
                <p className="text-xs text-[#8C8275] italic">No work roles added yet.</p>
              )}
              <div className="space-y-3">
                {form.work_experience.map((w) => (
                  <div
                    key={w.id}
                    className="p-3.5 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] space-y-2.5"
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
                          className="px-3 py-2 rounded-lg border border-[#DED6C8] bg-white text-xs"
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
                          className="px-3 py-2 rounded-lg border border-[#DED6C8] bg-white text-xs"
                        />
                        <input
                          type="text"
                          value={w.period}
                          onChange={(e) =>
                            updateListItem("work_experience", w.id, { period: e.target.value })
                          }
                          placeholder="Period (e.g. 2023 – Present)"
                          className="px-3 py-2 rounded-lg border border-[#DED6C8] bg-white text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeListItem("work_experience", w.id)}
                        title="Remove role"
                        className="p-1.5 rounded-lg text-[#8C8275] hover:text-[#B34B2D] hover:bg-[#FDF1EC]"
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
                      className="w-full px-3 py-2 rounded-lg border border-[#DED6C8] bg-white text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Education Editor */}
            <div className="pt-4 border-t border-[#EFE9DE] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6D6458] flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[#2F5D50]" />
                  Education
                </h3>
                <button
                  type="button"
                  onClick={addEducation}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DFD1] text-xs font-semibold text-[#1F1D1A]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Education
                </button>
              </div>
              {form.education.length === 0 && (
                <p className="text-xs text-[#8C8275] italic">No education entries added yet.</p>
              )}
              <div className="space-y-3">
                {form.education.map((ed) => (
                  <div
                    key={ed.id}
                    className="p-3.5 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] space-y-2.5"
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
                          className="px-3 py-2 rounded-lg border border-[#DED6C8] bg-white text-xs"
                        />
                        <input
                          type="text"
                          value={ed.institution}
                          onChange={(e) =>
                            updateListItem("education", ed.id, { institution: e.target.value })
                          }
                          placeholder="University / School"
                          className="px-3 py-2 rounded-lg border border-[#DED6C8] bg-white text-xs"
                        />
                        <input
                          type="text"
                          value={ed.period}
                          onChange={(e) =>
                            updateListItem("education", ed.id, { period: e.target.value })
                          }
                          placeholder="Years (e.g. 2018 – 2022)"
                          className="px-3 py-2 rounded-lg border border-[#DED6C8] bg-white text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => removeListItem("education", ed.id)}
                        title="Remove education"
                        className="p-1.5 rounded-lg text-[#8C8275] hover:text-[#B34B2D] hover:bg-[#FDF1EC]"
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
                      className="w-full px-3 py-2 rounded-lg border border-[#DED6C8] bg-white text-xs"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Achievements & Milestones Editor */}
            <div className="pt-4 border-t border-[#EFE9DE] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#6D6458] flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-[#B5651D]" />
                  Achievements, Certifications & Projects
                </h3>
                <button
                  type="button"
                  onClick={addAchievement}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DFD1] text-xs font-semibold text-[#1F1D1A]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Milestone
                </button>
              </div>
              {form.achievements.length === 0 && (
                <p className="text-xs text-[#8C8275] italic">
                  No achievements, certifications, talks, or side projects added yet.
                </p>
              )}
              <div className="space-y-3">
                {form.achievements.map((ach) => (
                  <div
                    key={ach.id}
                    className="p-3.5 rounded-xl border border-[#E5DDD0] bg-[#FAF7F2] flex items-start justify-between gap-2"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 flex-1">
                      <select
                        value={ach.kind}
                        onChange={(e) =>
                          updateListItem("achievements", ach.id, {
                            kind: e.target.value as AchievementKind,
                          })
                        }
                        className="sm:col-span-3 px-2.5 py-2 rounded-lg border border-[#DED6C8] bg-white text-xs"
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
                        className="sm:col-span-5 px-3 py-2 rounded-lg border border-[#DED6C8] bg-white text-xs"
                      />
                      <input
                        type="text"
                        value={ach.context || ""}
                        onChange={(e) =>
                          updateListItem("achievements", ach.id, { context: e.target.value })
                        }
                        placeholder="Issuer / Event (optional)"
                        className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#DED6C8] bg-white text-xs"
                      />
                      <input
                        type="text"
                        value={ach.year || ""}
                        onChange={(e) =>
                          updateListItem("achievements", ach.id, { year: e.target.value })
                        }
                        placeholder="Year"
                        className="sm:col-span-2 px-3 py-2 rounded-lg border border-[#DED6C8] bg-white text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeListItem("achievements", ach.id)}
                      title="Remove milestone"
                      className="p-1.5 rounded-lg text-[#8C8275] hover:text-[#B34B2D] hover:bg-[#FDF1EC]"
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
        <section className="bg-[#FFFDF9] border border-[#E8E1D5] rounded-2xl p-6 shadow-2xs space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold">Background & Highlights</h2>
            {isOwnProfile && (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="text-xs font-semibold text-[#C85A3A] hover:underline"
              >
                + Add / Edit
              </button>
            )}
          </div>

          {!hasAnyBackground ? (
            <div className="p-5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-sm text-[#6D6458]">
                {isOwnProfile
                  ? "Add where you're working, your education, or achievements & projects so folks know your story."
                  : "No work, education, or achievements listed yet."}
              </p>
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="px-3.5 py-2 rounded-xl bg-[#1F1D1A] text-white text-xs font-semibold shrink-0 self-start"
                >
                  Add Background
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Working / Experience */}
              <div className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-[#C85A3A]" />
                  Working
                </h3>
                {workList.length === 0 ? (
                  <p className="text-xs text-[#8C8275] italic">Not listed yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {workList.map((w) => (
                      <div
                        key={w.id}
                        className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] space-y-1"
                      >
                        <p className="text-sm font-semibold text-[#1F1D1A]">{w.role}</p>
                        <p className="text-xs font-medium text-[#574F45]">
                          {w.organization}
                          {w.period ? ` · ${w.period}` : ""}
                        </p>
                        {w.description && (
                          <p className="text-xs text-[#6D6458] leading-relaxed pt-0.5">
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
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[#2F5D50]" />
                  Education
                </h3>
                {eduList.length === 0 ? (
                  <p className="text-xs text-[#8C8275] italic">Not listed yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {eduList.map((ed) => (
                      <div
                        key={ed.id}
                        className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] space-y-1"
                      >
                        <p className="text-sm font-semibold text-[#1F1D1A]">{ed.degree}</p>
                        <p className="text-xs font-medium text-[#574F45]">
                          {ed.institution}
                          {ed.period ? ` · ${ed.period}` : ""}
                        </p>
                        {ed.details && (
                          <p className="text-xs text-[#6D6458] leading-relaxed pt-0.5">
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
                <h3 className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-[#B5651D]" />
                  Achievements & More
                </h3>
                {achList.length === 0 ? (
                  <p className="text-xs text-[#8C8275] italic">Not listed yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {achList.map((a) => (
                      <div
                        key={a.id}
                        className="p-3.5 rounded-xl bg-[#FAF7F2] border border-[#EAE2D6] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-[#EFE9DE] text-[10px] font-semibold uppercase tracking-wide text-[#5B5246]">
                            {a.kind}
                          </span>
                          {a.year && <span className="text-[11px] text-[#7A7164]">{a.year}</span>}
                        </div>
                        <p className="text-sm font-semibold text-[#1F1D1A] leading-snug">
                          {a.title}
                        </p>
                        {a.context && <p className="text-xs text-[#6D6458]">{a.context}</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {isOwnProfile && (
        <section className="bg-[#FFFDF9] border border-[#E8E1D5] rounded-2xl p-6 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-xl font-semibold flex items-center gap-2">
              <CalendarCheck className="w-5 h-5 text-[#2F5D50]" />
              Your Knowledge Dates
            </h2>
            <Link to="/messages" className="text-xs font-semibold text-[#C85A3A] hover:underline">
              Open Group Messages →
            </Link>
          </div>

          {myDates.length === 0 ? (
            <p className="text-sm text-[#7A7164]">
              No Knowledge Dates scheduled yet. Once your Huddle group chats, use “Plan Date” to lock one in!
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {myDates.map((kd) => {
                const others = (kd.members || []).filter((m) => m.id !== currentUser?.id);
                return (
                  <div
                    key={kd.id}
                    className="p-4 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold capitalize ${
                            kd.status === "confirmed"
                              ? "bg-[#EBF3F1] text-[#2F5D50]"
                              : "bg-[#FEF6E6] text-[#9A6715]"
                          }`}
                        >
                          {kd.status}
                        </span>
                        <span className="text-xs font-medium text-[#6D6458] flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {formatDateTime(kd.scheduled_at)}
                        </span>
                      </div>
                      <h3 className="font-display text-base font-semibold text-[#1F1D1A]">
                        {kd.post_title}
                      </h3>
                      <div className="flex items-center gap-2 text-xs text-[#574F45]">
                        <div className="flex -space-x-1.5">
                          {others.slice(0, 3).map((m) => (
                            <Avatar
                              key={m.id}
                              name={m.name}
                              color={m.avatar_color}
                              size="xs"
                              className="ring-2 ring-[#FAF7F2]"
                            />
                          ))}
                        </div>
                        <span className="truncate">
                          with {others.map((m) => m.name.split(" ")[0]).join(", ") || "group"}
                        </span>
                      </div>
                      {kd.place_or_link && (
                        <p className="text-xs text-[#6D6458] flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5" />
                          {kd.place_or_link}
                        </p>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => navigate(`/messages?conversationId=${kd.conversation_id}`)}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-[#DED6C8] hover:border-[#1F1D1A] text-xs font-semibold text-[#1F1D1A]"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      View Group Chat
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <section className="bg-[#FFFDF9] border border-[#E8E1D5] rounded-2xl p-6 shadow-2xs space-y-4">
        <h2 className="font-display text-xl font-semibold">
          Open Huddles by {profile.name.split(" ")[0]}
        </h2>
        {posts.length === 0 ? (
          <p className="text-sm text-[#7A7164]">No open Huddles right now.</p>
        ) : (
          <div className="space-y-3">
            {posts.map((p) => (
              <div
                key={p.id}
                className="p-4 rounded-xl border border-[#EAE2D6] bg-[#FAF7F2] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <FormatBadge format={p.format} />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#1F1D1A]">{p.title}</h3>
                  <p className="text-xs text-[#6D6458] line-clamp-2">{p.description}</p>
                </div>
                <Link
                  to={isOwnProfile ? "/my-huddles" : "/feed"}
                  className="px-3.5 py-2 rounded-xl bg-[#1F1D1A] text-white text-xs font-semibold shrink-0 text-center"
                >
                  {isOwnProfile ? "Manage →" : "See in Feed →"}
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
