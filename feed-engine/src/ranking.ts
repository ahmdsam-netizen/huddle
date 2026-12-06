import type { FeedViewer } from "./middleware/auth.js";

export interface FeedPostCandidate {
  id: number;
  author_id: number;
  title: string;
  description: string;
  tags: string[];
  format: string;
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
  my_request: {
    id: number;
    status: string;
    note: string;
    conversation_id: number | null;
  } | null;
}

/**
 * Scores and ranks Huddle posts for the feed.
 * Recency remains the primary signal so newly published Huddles surface immediately,
 * while tag affinity, seat availability, and location match break ties and elevate relevant posts.
 */
export function rankFeedPosts(
  posts: FeedPostCandidate[],
  viewer: FeedViewer | null | undefined,
  sortMode: "recommended" | "recent" = "recommended"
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
      }

      if (
        viewerLoc &&
        post.format === "in-person" &&
        post.author.location.toLowerCase().includes(viewerLoc)
      ) {
        affinityScore += 8;
      }
    }

    const seatsLeft = Math.max(0, (post.max_members || 6) - (post.approved_count + 1));
    const availabilityBoost = seatsLeft > 0 ? 5 : -20;

    const totalScore = recencyScore + affinityScore + availabilityBoost;
    return { post, totalScore };
  });

  scored.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return b.post.id - a.post.id;
  });

  return scored.map((entry) => entry.post);
}
