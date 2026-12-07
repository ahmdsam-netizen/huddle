import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Moon, Settings, Sun, ThumbsDown, ThumbsUp, X } from "lucide-react";
import { useTheme, type Theme } from "../context/ThemeContext";
import { apiFetch, formatRelativeDate } from "../lib/api";
import Avatar from "../components/Avatar";
import FormatBadge from "../components/FormatBadge";
import InteractionBadge from "../components/InteractionBadge";
import type { HuddleInterestPreference, MarkedHuddleInterest } from "../types";

const THEME_OPTIONS: Array<{
  id: Theme;
  label: string;
  description: string;
  icon: typeof Sun;
  preview: {
    canvas: string;
    card: string;
    border: string;
    accent: string;
    ink: string;
    muted: string;
  };
}> = [
  {
    id: "light",
    label: "Light",
    description: "Warm parchment canvas with crisp daylight contrast.",
    icon: Sun,
    preview: {
      canvas: "#FAF7F2",
      card: "#FFFDF9",
      border: "#E8E1D5",
      accent: "#C85A3A",
      ink: "#1F1D1A",
      muted: "#CFC6B8",
    },
  },
  {
    id: "dark",
    label: "Dark",
    description: "Deep espresso surfaces designed for low-light focus.",
    icon: Moon,
    preview: {
      canvas: "#141210",
      card: "#1C1916",
      border: "#312B25",
      accent: "#E89275",
      ink: "#F5EFE6",
      muted: "#423A32",
    },
  },
];

export default function ConfigurationPage() {
  const { theme, setTheme, toggleTheme } = useTheme();
  const [interestTab, setInterestTab] = useState<HuddleInterestPreference>("interesting");
  const [interests, setInterests] = useState<MarkedHuddleInterest[]>([]);
  const [loadingInterests, setLoadingInterests] = useState(true);
  const [interestError, setInterestError] = useState("");
  const [busyPostId, setBusyPostId] = useState<number | null>(null);

  const loadInterests = useCallback(async () => {
    setLoadingInterests(true);
    setInterestError("");
    try {
      const data = await apiFetch<{ interests: MarkedHuddleInterest[] }>("/posts/interests");
      setInterests(data.interests || []);
    } catch (err) {
      setInterestError(err instanceof Error ? err.message : "Failed to load marked Huddles");
    } finally {
      setLoadingInterests(false);
    }
  }, []);

  useEffect(() => {
    void loadInterests();
  }, [loadInterests]);

  const handleUpdatePreference = async (
    postId: number,
    preference: HuddleInterestPreference | null
  ) => {
    setBusyPostId(postId);
    setInterestError("");
    try {
      await apiFetch(`/posts/${postId}/interest`, {
        method: "PUT",
        body: JSON.stringify({ preference }),
      });
      if (!preference) {
        setInterests((prev) => prev.filter((item) => item.post_id !== postId));
      } else {
        setInterests((prev) =>
          prev.map((item) =>
            item.post_id === postId
              ? { ...item, preference, marked_at: new Date().toISOString() }
              : item
          )
        );
      }
    } catch (err) {
      setInterestError(err instanceof Error ? err.message : "Failed to update preference");
    } finally {
      setBusyPostId(null);
    }
  };

  const interestingItems = interests.filter((i) => i.preference === "interesting");
  const notInterestingItems = interests.filter((i) => i.preference === "not_interesting");
  const visibleItems =
    interestTab === "interesting" ? interestingItems : notInterestingItems;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#C85A3A] dark:text-[#E89275] mb-1.5 inline-flex items-center gap-1.5">
          <Settings className="w-3.5 h-3.5" />
          Application Settings
        </p>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#1F1D1A] dark:text-[#F5EFE6]">
          Configuration
        </h1>
        <p className="text-sm sm:text-base text-[#6D6458] dark:text-[#A59B8E] mt-1">
          Update application preferences for how Huddle looks and behaves on this device.
        </p>
      </div>

      <section className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-5 sm:p-7 space-y-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EFE9DE] dark:border-[#2C2722]">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
              Appearance
            </h2>
            <p className="text-sm text-[#6D6458] dark:text-[#A59B8E] mt-0.5">
              Switch between Light and Dark mode. Changes apply immediately across the app.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={theme === "dark"}
            aria-label="Toggle dark mode"
            onClick={toggleTheme}
            className="inline-flex items-center gap-3 self-start sm:self-auto px-3.5 py-2 rounded-xl border border-[#DED6C8] dark:border-[#3A332C] bg-[#FAF7F2] dark:bg-[#24201C] hover:border-[#C85A3A] dark:hover:border-[#E89275] transition-colors"
          >
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
              {theme === "dark" ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-[#E89275]" />
                  Dark Mode
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-[#C85A3A]" />
                  Light Mode
                </>
              )}
            </span>
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                theme === "dark" ? "bg-[#C85A3A]" : "bg-[#D6CCBC]"
              }`}
            >
              <span
                className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
                  theme === "dark" ? "translate-x-4.5" : "translate-x-1"
                }`}
              />
            </span>
          </button>
        </div>

        <div
          role="radiogroup"
          aria-label="Application theme"
          className="grid grid-cols-1 sm:grid-cols-2 gap-4"
        >
          {THEME_OPTIONS.map((option) => {
            const Icon = option.icon;
            const isSelected = theme === option.id;

            return (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => setTheme(option.id)}
                className={`group text-left rounded-2xl border p-4 transition-all cursor-pointer ${
                  isSelected
                    ? "border-[#C85A3A] dark:border-[#E89275] bg-[#FAF7F2] dark:bg-[#24201C] ring-2 ring-[#C85A3A]/20 dark:ring-[#E89275]/20"
                    : "border-[#E8E1D5] dark:border-[#312B25] bg-white dark:bg-[#181512] hover:border-[#D6CCBC] dark:hover:border-[#423A32]"
                }`}
              >
                {/* Mini theme preview */}
                <div
                  className="rounded-xl p-3 mb-3.5 border"
                  style={{
                    backgroundColor: option.preview.canvas,
                    borderColor: option.preview.border,
                  }}
                >
                  <div
                    className="rounded-lg p-2.5 border space-y-2"
                    style={{
                      backgroundColor: option.preview.card,
                      borderColor: option.preview.border,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: option.preview.accent }}
                        />
                        <span
                          className="h-2 w-16 rounded-full"
                          style={{ backgroundColor: option.preview.ink }}
                        />
                      </div>
                      <span
                        className="h-2 w-8 rounded-full"
                        style={{ backgroundColor: option.preview.muted }}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div
                        className="h-1.5 w-full rounded-full"
                        style={{ backgroundColor: option.preview.muted }}
                      />
                      <div
                        className="h-1.5 w-3/4 rounded-full"
                        style={{ backgroundColor: option.preview.muted }}
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? "bg-[#FDF1EC] dark:bg-[#3A231C] text-[#C85A3A] dark:text-[#E89275]"
                          : "bg-[#F4EFE6] dark:bg-[#26221E] text-[#6D6458] dark:text-[#A59B8E]"
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
                        {option.label}
                      </p>
                      <p className="text-xs text-[#6D6458] dark:text-[#A59B8E] mt-0.5 leading-relaxed">
                        {option.description}
                      </p>
                    </div>
                  </div>

                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border transition-colors ${
                      isSelected
                        ? "bg-[#C85A3A] border-[#C85A3A] text-white"
                        : "border-[#D6CCBC] dark:border-[#423A32]"
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      <section className="bg-[#FFFDF9] dark:bg-[#1C1916] border border-[#E8E1D5] dark:border-[#312B25] rounded-2xl p-5 sm:p-7 space-y-5 shadow-2xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#EFE9DE] dark:border-[#2C2722]">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
              Interesting &amp; Not Interesting
            </h2>
            <p className="text-sm text-[#6D6458] dark:text-[#A59B8E] mt-0.5">
              A short overview of Huddles you&apos;ve marked to personalize your Feed.
            </p>
          </div>

          <div className="inline-flex p-1 rounded-xl bg-[#EFE9DE] dark:bg-[#26221E] border border-[#E4DDD0] dark:border-[#312B25] self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setInterestTab("interesting")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                interestTab === "interesting"
                  ? "bg-white dark:bg-[#1C1916] text-[#2F5D50] dark:text-[#82C9B4] shadow-xs"
                  : "text-[#6D6458] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6]"
              }`}
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              Interesting ({interestingItems.length})
            </button>
            <button
              type="button"
              onClick={() => setInterestTab("not_interesting")}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all inline-flex items-center gap-1.5 ${
                interestTab === "not_interesting"
                  ? "bg-white dark:bg-[#1C1916] text-[#B34B2D] dark:text-[#F2A88F] shadow-xs"
                  : "text-[#6D6458] dark:text-[#A59B8E] hover:text-[#1F1D1A] dark:hover:text-[#F5EFE6]"
              }`}
            >
              <ThumbsDown className="w-3.5 h-3.5" />
              Not Interesting ({notInterestingItems.length})
            </button>
          </div>
        </div>

        {interestError && (
          <div className="px-3.5 py-2.5 rounded-xl bg-[#FDF1EC] dark:bg-[#3A231C] border border-[#F2C6B6] dark:border-[#5C3529] text-[#B34B2D] dark:text-[#F2A88F] text-xs font-medium">
            {interestError}
          </div>
        )}

        {loadingInterests ? (
          <div className="space-y-3">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-20 rounded-xl bg-[#F2ECE2] dark:bg-[#2B2621] animate-pulse"
              />
            ))}
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="rounded-xl border border-[#EAE2D6] dark:border-[#312B25] bg-[#FAF7F2] dark:bg-[#24201C] p-6 text-center space-y-2">
            <p className="text-sm font-semibold text-[#1F1D1A] dark:text-[#F5EFE6]">
              {interestTab === "interesting"
                ? "No Huddles marked as Interesting yet"
                : "No Huddles marked as Not Interesting"}
            </p>
            <p className="text-xs text-[#6D6458] dark:text-[#A59B8E] max-w-md mx-auto">
              {interestTab === "interesting"
                ? "Mark Huddles as Interesting in the Feed to surface more topics and styles like them."
                : "Huddles you mark as Not Interesting in the Feed appear here and are tuned down in your recommendations."}
            </p>
            <Link
              to="/feed"
              className="inline-flex items-center gap-1.5 mt-1 px-3.5 py-1.5 rounded-lg bg-[#1F1D1A] dark:bg-[#F5EFE6] text-white dark:text-[#181512] text-xs font-semibold"
            >
              Browse Feed
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleItems.map((item) => {
              const oppositePref: HuddleInterestPreference =
                item.preference === "interesting" ? "not_interesting" : "interesting";
              return (
                <div
                  key={item.post_id}
                  className="p-3.5 rounded-xl border border-[#E8E1D5] dark:border-[#312B25] bg-[#FAF7F2] dark:bg-[#24201C] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <InteractionBadge type={item.post.interaction_type} />
                      <FormatBadge format={item.post.format} />
                      <span className="text-[11px] text-[#8C8275] dark:text-[#8F8578]">
                        Marked {formatRelativeDate(item.marked_at)}
                      </span>
                    </div>
                    <p className="font-display text-base font-semibold text-[#1F1D1A] dark:text-[#F5EFE6] truncate">
                      {item.post.title}
                    </p>
                    <p className="text-xs text-[#574F45] dark:text-[#C7BEB0] line-clamp-1">
                      {item.post.description}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#6D6458] dark:text-[#A59B8E]">
                      <Avatar
                        name={item.post.author.name}
                        color={item.post.author.avatar_color}
                        size="xs"
                        className="!w-4 !h-4 !text-[9px]"
                      />
                      <span>by {item.post.author.name}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={busyPostId === item.post_id}
                      onClick={() => handleUpdatePreference(item.post_id, oppositePref)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DED6C8] dark:border-[#3A332C] bg-white dark:bg-[#1C1916] hover:border-[#1F1D1A] dark:hover:border-[#F5EFE6] text-[11px] font-semibold text-[#574F45] dark:text-[#C7BEB0] disabled:opacity-50"
                    >
                      {oppositePref === "interesting" ? (
                        <>
                          <ThumbsUp className="w-3 h-3" />
                          Interesting
                        </>
                      ) : (
                        <>
                          <ThumbsDown className="w-3 h-3" />
                          Not Interesting
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={busyPostId === item.post_id}
                      onClick={() => handleUpdatePreference(item.post_id, null)}
                      title="Remove mark"
                      className="p-1.5 rounded-lg text-[#8C8275] dark:text-[#8F8578] hover:text-[#B34B2D] dark:hover:text-[#F2A88F] hover:bg-[#FDF1EC] dark:hover:bg-[#3A231C] disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
