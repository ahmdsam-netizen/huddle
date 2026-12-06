import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, X, Sparkles, Clock, MapPin, Send, Globe, Coffee, Link2, Users } from "lucide-react";
import { apiFetch, formatAvailability } from "../lib/api";
import { useAuth } from "../context/AuthContext";
import Avatar from "../components/Avatar";
import FormatBadge from "../components/FormatBadge";
import InteractionBadge, {
  INTERACTION_META,
  INTERACTION_OPTIONS,
} from "../components/InteractionBadge";
import type { PostInteractionType } from "../types";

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
  const [interactionType, setInteractionType] = useState<PostInteractionType>("learn");
  const [format, setFormat] = useState<"virtual" | "in-person">("virtual");
  const [virtualLink, setVirtualLink] = useState("");
  const [inPersonLocation, setInPersonLocation] = useState("");
  const [availability, setAvailability] = useState("");
  const [maxMembers, setMaxMembers] = useState<number>(6);
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const locationOrLink = format === "virtual" ? virtualLink : inPersonLocation;
  const activeInteraction = INTERACTION_META[interactionType];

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
    if (!Number.isInteger(maxMembers) || maxMembers < 2 || maxMembers > 6) {
      setError("Max people in a Huddle must be between 2 and 6.");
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
          interaction_type: interactionType,
          location_or_link: locationOrLink,
          availability,
          max_members: maxMembers,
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
        <p className="text-sm sm:text-base text-[#6D6458] dark:text-[#A59B8E] mt-1">
          Set the intent and topic for your Huddle—whether you&apos;re looking to learn, teach, debate, or ask. Everyone you approve joins this Huddle&apos;s group.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-5 sm:p-7 space-y-5 shadow-2xs"
        >
          {error && (
            <div className="p-3 rounded-xl bg-[#FDF1EC] dark:bg-[#3A231C] border border-[#F2C6B6] dark:border-[#5C3529] text-[#B34B2D] dark:text-[#F2A88F] text-sm">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-2">
              Interaction Type *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {INTERACTION_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const isSelected = interactionType === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setInteractionType(opt.value)}
                    className={`p-3 rounded-xl border text-left transition-all flex items-start gap-2.5 ${
                      isSelected
                        ? "bg-[#1F1D1A] text-white border-[#1F1D1A] dark:bg-[#F5EFE6] dark:text-[#181512] dark:border-[#F5EFE6]"
                        : "bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] border-[#DED6C8] dark:border-[#3A332C] hover:bg-[#FAF7F2] dark:hover:bg-[#2B2621]"
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 mt-0.5 shrink-0 ${
                        isSelected
                          ? "text-[#E89275] dark:text-[#C85A3A]"
                          : "text-[#C85A3A] dark:text-[#E89275]"
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs sm:text-sm font-semibold leading-tight">{opt.label}</p>
                      <p
                        className={`text-[11px] mt-0.5 leading-snug ${
                          isSelected
                            ? "text-[#D7CEC0] dark:text-[#574F45]"
                            : "text-[#6D6458] dark:text-[#A59B8E]"
                        }`}
                      >
                        {opt.shortHint}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
              Topic Title *
            </label>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={activeInteraction.titlePlaceholder}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
              {activeInteraction.descriptionLabel} *
            </label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={activeInteraction.descriptionPlaceholder}
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-2">
              Huddle Format *
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              {(
                [
                  { value: "virtual", label: "Virtual", icon: Globe },
                  { value: "in-person", label: "In-Person", icon: Coffee },
                ] as const
              ).map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFormat(opt.value)}
                    className={`py-2.5 px-3 rounded-xl border text-xs sm:text-sm font-semibold transition-all inline-flex items-center justify-center gap-2 ${
                      format === opt.value
                        ? "bg-[#1F1D1A] text-white border-[#1F1D1A] dark:bg-[#F5EFE6] dark:text-[#181512] dark:border-[#F5EFE6]"
                        : "bg-white dark:bg-[#24201C] text-[#574F45] dark:text-[#C7BEB0] border-[#DED6C8] dark:border-[#3A332C] hover:bg-[#FAF7F2] dark:hover:bg-[#2B2621]"
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {format === "virtual" ? (
            <div className="rounded-xl border border-[#CFE3DD] dark:border-[#2C4A42] bg-[#F4F9F7] dark:bg-[#182622] p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#2F5D50] dark:text-[#7EC4B0]">
                <Globe className="w-3.5 h-3.5" />
                Virtual Meetup
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3E3831] dark:text-[#D4CBC0] mb-1.5">
                  Meetup Link
                </label>
                <div className="relative">
                  <Link2 className="w-4 h-4 text-[#6D857E] dark:text-[#7EC4B0] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={virtualLink}
                    onChange={(e) => setVirtualLink(e.target.value)}
                    placeholder="e.g. https://meet.google.com/abc-defg-hij"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[#CFE3DD] dark:border-[#2C4A42] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:outline-none focus:ring-2 focus:ring-[#2F5D50]/30"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-[#F2C6B6] dark:border-[#5C3529] bg-[#FDF6F2] dark:bg-[#2C1C17] p-4 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#B34B2D] dark:text-[#F2A88F]">
                <Coffee className="w-3.5 h-3.5" />
                In-Person Meetup
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#3E3831] dark:text-[#D4CBC0] mb-1.5">
                  Location
                </label>
                <div className="relative">
                  <MapPin className="w-4 h-4 text-[#9A8F80] dark:text-[#E89275] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={inPersonLocation}
                    onChange={(e) => setInPersonLocation(e.target.value)}
                    placeholder="e.g. Blue Tokai Coffee, Indiranagar"
                    className="w-full pl-9 pr-3.5 py-2.5 rounded-xl border border-[#F2C6B6] dark:border-[#5C3529] bg-white dark:bg-[#1C1916] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
                  />
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                Preferred Date &amp; Time *
              </label>
              <input
                type="datetime-local"
                required
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
                Max People in Huddle (2–6) *
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {[2, 3, 4, 5, 6].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setMaxMembers(count)}
                    className={`py-2.5 rounded-xl border text-xs sm:text-sm font-semibold transition-all ${
                      maxMembers === count
                        ? "bg-[#1F1D1A] text-white border-[#1F1D1A] dark:bg-[#F5EFE6] dark:text-[#181512] dark:border-[#F5EFE6]"
                        : "bg-white dark:bg-[#24201C] text-[#574F45] dark:text-[#C7BEB0] border-[#DED6C8] dark:border-[#3A332C] hover:bg-[#FAF7F2] dark:hover:bg-[#2B2621]"
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
              <p className="text-[11px] text-[#7A7164] dark:text-[#A59B8E] mt-1.5">
                Includes you as host. Auto-closes once {maxMembers} people join.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6D6458] dark:text-[#A59B8E] mb-1.5">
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
                className="flex-1 px-3.5 py-2 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#24201C] text-[#1F1D1A] dark:text-[#F5EFE6] placeholder:text-[#8C8275] text-sm focus:outline-none focus:ring-2 focus:ring-[#C85A3A]/30"
              />
              <button
                type="button"
                onClick={() => addTag(tagInput)}
                className="px-3.5 py-2 rounded-xl bg-[#F3EDE3] dark:bg-[#26221E] hover:bg-[#E7DFD1] dark:hover:bg-[#302A24] text-sm font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] inline-flex items-center gap-1"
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
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#1F1D1A] dark:bg-[#F5EFE6] text-white dark:text-[#181512] text-xs font-medium"
                  >
                    #{t}
                    <button
                      type="button"
                      onClick={() => removeTag(t)}
                      className="hover:text-[#E89275] dark:hover:text-[#C85A3A]"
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
                  className="px-2.5 py-1 rounded-full bg-[#FAF7F2] dark:bg-[#24201C] border border-[#E5DDD0] dark:border-[#312B25] hover:border-[#C85A3A] dark:hover:border-[#E89275] text-xs text-[#6D6458] dark:text-[#A59B8E] transition-colors"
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
              className="px-4 py-2.5 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] text-sm font-semibold text-[#574F45] dark:text-[#C7BEB0] hover:bg-[#FAF7F2] dark:hover:bg-[#26221E]"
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
          <p className="text-xs font-semibold uppercase tracking-wider text-[#7A7164] dark:text-[#A59B8E] px-1">
            Live Feed Preview
          </p>
          <div className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-5 shadow-2xs">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div className="flex items-center gap-3 min-w-0">
                <Avatar name={user?.name} color={user?.avatar_color} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] truncate">{user?.name}</p>
                  <p className="text-xs text-[#6D6458] dark:text-[#A59B8E] truncate">
                    {user?.headline || user?.location || "Huddle Member"}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 flex-wrap justify-end">
                <InteractionBadge type={interactionType} />
                <FormatBadge format={format} />
              </div>
            </div>

            <h3 className="font-display text-xl font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] mb-2">
              {title.trim() || "Your Huddle topic appears here"}
            </h3>
            <p className="text-sm text-[#4A433A] dark:text-[#D4CBC0] leading-relaxed mb-4 whitespace-pre-line">
              {description.trim() ||
                "Describe the idea, question, or skill you want to jam on with someone curious."}
            </p>

            {tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mb-4">
                {tags.map((t) => (
                  <span
                    key={t}
                    className="px-2.5 py-1 rounded-lg bg-[#F5F0E7] dark:bg-[#26221E] text-xs font-medium text-[#574F45] dark:text-[#C7BEB0]"
                  >
                    #{t}
                  </span>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-4 text-xs text-[#6D6458] dark:text-[#A59B8E] pb-4 border-b border-[#EFE9DE] dark:border-[#2C2722]">
              <span className="inline-flex items-center gap-1.5">
                {format === "virtual" ? (
                  <>
                    <Link2 className="w-3.5 h-3.5 text-[#2F5D50] dark:text-[#7EC4B0]" />
                    {virtualLink.trim() || "Meetup link"}
                  </>
                ) : (
                  <>
                    <MapPin className="w-3.5 h-3.5 text-[#B34B2D] dark:text-[#E89275]" />
                    {inPersonLocation.trim() || "Meeting location"}
                  </>
                )}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#9A8F80] dark:text-[#8F8578]" />
                {availability.trim()
                  ? formatAvailability(availability)
                  : "Select preferred date & time"}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#9A8F80] dark:text-[#8F8578]" />
                Up to {maxMembers} people
              </span>
            </div>

            <div className="pt-4 flex items-center justify-between">
              <span className="text-xs text-[#8C8275] dark:text-[#8F8578]">What others will see</span>
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#C85A3A]/15 dark:bg-[#E89275]/15 text-[#B34B2D] dark:text-[#F2A88F] text-xs font-semibold">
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
