import type { FeedViewer } from "./middleware/auth.js";

export interface FeedPostCandidate {
  id: number;
  author_id: number;
  title: string;
  description: string;
  tags: string[];
  format: string;
  interaction_type: string;
  location_or_link: string;
  availability: string;
  max_members: number;
  status: string;
  created_at: Date | string;
  author: {
    id: number;
    name: string;
    headline: string;
    avatar_color: string;
    location: string;
  };
  group_conversation_id: number | null;
  request_count: number;
  approved_count: number;
  pending_count?: number;
  my_interest?: "interesting" | "not_interesting" | null;
  my_request: {
    id: number;
    status: string;
    note: string;
    conversation_id: number | null;
  } | null;
}

export interface InterestSignals {
  likedTags: Map<string, number>;
  dislikedTags: Map<string, number>;
  likedInteractions: Map<string, number>;
  dislikedInteractions: Map<string, number>;
  likedAuthors: Set<number>;
  dislikedAuthors: Set<number>;
}

/**
 * Scores and ranks Huddle posts for the feed.
 * Recency remains the primary signal so newly published Huddles surface immediately,
 * while tag affinity, user interesting/not-interesting signals, seat availability,
 * and location match personalize and rank relevant posts.
 */
export function rankFeedPosts(
  posts: FeedPostCandidate[],
  viewer: FeedViewer | null | undefined,
  sortMode: "recommended" | "recent" = "recommended",
  interestSignals?: InterestSignals
): FeedPostCandidate[] {
  if (sortMode === "recent") {
    return [...posts].sort((a, b) => {
      const timeDiff = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      return timeDiff !== 0 ? timeDiff : b.id - a.id;
    });
  }

  const learnSet = new Set((viewer?.want_to_learn || []).map((t) => t.toLowerCase()));
  const shareSet = new Set((viewer?.can_share || []).map((t) => t.toLowerCase()));
  const viewerLoc = (viewer?.location || "").trim().toLowerCase();
  const now = Date.now();

  const scored = posts.map((post) => {
    const ageHours = Math.max(0, (now - new Date(post.created_at).getTime()) / (1000 * 60 * 60));
    // Smooth recency decay (0..100) so fresh posts naturally sit near the top
    const recencyScore = 100 / (1 + ageHours / 24);

    let affinityScore = 0;
    if (viewer) {
      for (const tag of post.tags || []) {
        const norm = tag.toLowerCase();
        if (learnSet.has(norm)) affinityScore += 12;
        else if (shareSet.has(norm)) affinityScore += 6;

        if (interestSignals) {
          const likedCount = interestSignals.likedTags.get(norm) || 0;
          const dislikedCount = interestSignals.dislikedTags.get(norm) || 0;
          if (likedCount > 0) affinityScore += Math.min(24, likedCount * 10);
          if (dislikedCount > 0) affinityScore -= Math.min(20, dislikedCount * 8);
        }
      }

      if (interestSignals) {
        const iType = (post.interaction_type || "learn").toLowerCase();
        const likedInt = interestSignals.likedInteractions.get(iType) || 0;
        const dislikedInt = interestSignals.dislikedInteractions.get(iType) || 0;
        if (likedInt > 0) affinityScore += Math.min(12, likedInt * 4);
        if (dislikedInt > 0) affinityScore -= Math.min(10, dislikedInt * 4);

        if (interestSignals.likedAuthors.has(post.author_id)) affinityScore += 6;
        if (interestSignals.dislikedAuthors.has(post.author_id)) affinityScore -= 8;
      }

      if (
        viewerLoc &&
        post.format === "in-person" &&
        post.author.location.toLowerCase().includes(viewerLoc)
      ) {
        affinityScore += 8;
      }
    }

    let directInterestAdjustment = 0;
    if (post.my_interest === "interesting") directInterestAdjustment = 25;
    else if (post.my_interest === "not_interesting") directInterestAdjustment = -150;

    const seatsLeft = Math.max(0, (post.max_members || 6) - (post.approved_count + 1));
    const availabilityBoost = seatsLeft > 0 ? 5 : -20;

    const totalScore = recencyScore + affinityScore + availabilityBoost + directInterestAdjustment;
    return { post, totalScore };
  });

  scored.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return b.post.id - a.post.id;
  });

  return scored.map((entry) => entry.post);
}
