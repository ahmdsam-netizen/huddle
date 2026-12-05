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
} from "lucide-react";
import { apiFetch, formatDateTime } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";
import FormatBadge from "../components/FormatBadge";
import type { KnowledgeDateSummary, Post, User } from "../types";

const COLOR_OPTIONS = [
  "#C85A3A",
  "#3D6B5E",
  "#8E5572",
  "#3B5998",
  "#B5651D",
  "#4A6B82",
  "#6B5B95",
];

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
  const [form, setForm] = useState<{
    name: string;
    headline: string;
    location: string;
    bio: string;
    avatar_color: string;
    can_share: string[];
    want_to_learn: string[];
  }>({
    name: "",
    headline: "",
    location: "",
    bio: "",
    avatar_color: "#C85A3A",
    can_share: [],
    want_to_learn: [],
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
                <p className="text-xs text-[#6D6458]">Topics Hosted</p>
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
          <form onSubmit={handleSave} className="space-y-5">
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
              No Knowledge Dates scheduled yet. Once your post group chats, use “Plan Date” to lock one in!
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
          Open Knowledge Dates by {profile.name.split(" ")[0]}
        </h2>
        {posts.length === 0 ? (
          <p className="text-sm text-[#7A7164]">No open topics posted right now.</p>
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
                  to={isOwnProfile ? "/my-posts" : "/feed"}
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
