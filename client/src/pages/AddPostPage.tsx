import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, X, Sparkles, Clock, MapPin, Send } from "lucide-react";
import { apiFetch, formatAvailability } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";
import FormatBadge from "../components/FormatBadge";
import type { PostFormat } from "../types";

const SUGGESTED_TAGS = [
  "System Design",
  "AI Agents",
  "UX Research",
  "React",
  "Product Strategy",
  "Indie Hacking",
  "Career Craft",
  "Design Systems",
  "Rust",
  "Books & Essays",
];

export default function AddPostPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [format, setFormat] = useState<PostFormat>("either");
  const [locationOrLink, setLocationOrLink] = useState("");
  const [availability, setAvailability] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const addTag = (raw: string) => {
    const clean = raw.trim().replace(/^#/, "");
    if (!clean) return;
    if (tags.some((t) => t.toLowerCase() === clean.toLowerCase())) return;
    if (tags.length >= 6) return;
    setTags([...tags, clean]);
    setTagInput("");
  };

  const removeTag = (tag: string) => {
    setTags(tags.filter((t) => t !== tag));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    if (!availability.trim()) {
      setError("Please choose your preferred date and time for this Huddle.");
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch("/posts", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          format,
          location_or_link: locationOrLink,
          availability,
          tags,
        }),
      });
      navigate("/my-huddles");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create Huddle");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight">
          Start a Huddle
        </h1>
        <p className="text-sm sm:text-base text-[#6D6458] mt-1">
          Share a topic you want to discuss, teach, or learn together. Everyone you approve joins this Huddle's group.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-[#FFFDF9] border border-[#E8E1D5] rounded-2xl p-5 sm:p-7 space-y-5 shadow-2xs"
        >
          {error && (
            <div className="p-3 rounded-xl bg-[#FDF1EC] border border-[#F2C6B6] text-[#B34B2D] text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
              Topic Title *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Coffee & Deep Dive: Designing Resilient Rate Limiters"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
              What will we explore? *
            </label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what you're curious about, what you can bring to the table, and who might enjoy this conversation..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-2">
              Preferred Format
            </label>
            <div className="grid grid-cols-3 gap-2.5">
              {(
                [
                  { value: "either", label: "Either" },
                  { value: "virtual", label: "Virtual Call" },
                  { value: "in-person", label: "In-Person" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFormat(opt.value)}
                  className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all ${
                    format === opt.value
                      ? "bg-[#1F1D1A] text-white border-[#1F1D1A]"
                      : "bg-white text-[#574F45] border-[#DED6C8] hover:bg-[#FAF7F2]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                Where / Platform
              </label>
              <input
                type="text"
                value={locationOrLink}
                onChange={(e) => setLocationOrLink(e.target.value)}
                placeholder="e.g. Koramangala Cafe or Google Meet"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
                Preferred Date &amp; Time *
              </label>
              <input
                type="datetime-local"
                required
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] mb-1.5">
              Topic Tags (up to 6)
            </label>
            <div className="flex gap-2 mb-2.5">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addTag(tagInput);
                  }
                }}
                placeholder="Type a tag and press Enter"
                className="flex-1 px-3.5 py-2 rounded-xl border border-[#DED6C8] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
              />
              <button
                type="button"
                onClick={() => addTag(tagInput)}
                className="px-3.5 py-2 rounded-xl bg-[#F3EDE3] hover:bg-[#E7DFD1] text-sm font-semibold text-[#1F1D1A] inline-flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                Add
              </button>
            </div>

            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-3">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1F1D1A] text-white text-xs font-medium"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() => removeTag(t)}
                      className="hover:text-[#E89275]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {SUGGESTED_TAGS.filter(
                (st) => !tags.some((t) => t.toLowerCase() === st.toLowerCase())
              ).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => addTag(st)}
                  className="px-2.5 py-1 rounded-full bg-[#FAF7F2] border border-[#E5DDD0] hover:border-[#C85A3A] text-xs text-[#6D6458] transition-colors"
                >
                  + {st}
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2 flex justify-end gap-3">
            <button
              type="button"
              onClick={() => navigate("/feed")}
              className="px-4 py-2.5 rounded-xl border border-[#DED6C8] text-sm font-semibold text-[#574F45] hover:bg-[#FAF7F2]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C85A3A] hover:bg-[#B24D30] text-white text-sm font-semibold shadow-xs transition-colors disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              {submitting ? "Publishing..." : "Publish Huddle"}
            </button>
          </div>
        </form>

        {/* Live Feed Preview */}
        <div className="lg:col-span-5 space-y-3 lg:sticky lg:top-8">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] px-1">
            Live Feed Preview
          </p>
          <div className="bg-[#FFFDF9] border border-[#E8E1D5] rounded-2xl p-5 shadow-2xs">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={user?.name} color={user?.avatar_color} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1F1D1A] truncate">{user?.name}</p>
                  <p className="text-xs text-[#6D6458] truncate">
                    {user?.headline || user?.location || "Huddle Member"}
                  </p>
                </div>
              </div>
              <FormatBadge format={format} />
            </div>

            <h3 className="font-display text-xl font-semibold text-[#1F1D1A] mb-2">
              {title.trim() || "Your Huddle topic appears here"}
            </h3>
            <p className="text-sm text-[#4A433A] leading-relaxed mb-4 whitespace-pre-line">
              {description.trim() ||
                "Describe the idea, question, or skill you want to jam on with someone curious."}
            </p>

            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-4">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="px-2.5 py-1 rounded-lg bg-[#F5F0E7] text-xs font-medium text-[#574F45]"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-4 text-xs text-[#6D6458] pb-4 border-b border-[#EFE9DE]">
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#9A8F80]" />
                {locationOrLink.trim() || "Location or call link"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#9A8F80]" />
                {availability.trim()
                  ? formatAvailability(availability)
                  : "Select preferred date & time"}
              </span>
            </div>

            <div className="pt-4 flex items-center justify-between">
              <span className="text-xs text-[#8C8275]">What others will see</span>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#C85A3A]/15 text-[#B34B2D] text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                Count Me In
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
