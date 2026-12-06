import express, { type Request, type Response } from "express";
import type { QueryResultRow } from "pg";
import { formatPost, formatUser, query, safeJsonParse } from "../db.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";
import type {
  AchievementItem,
  AchievementKind,
  EducationItem,
  HuddleFeedback,
  WorkItem,
} from "../types.js";

const router = express.Router();

const VALID_KINDS = new Set<AchievementKind>([
  "Achievement",
  "Award",
  "Certification",
  "Project",
  "Talk",
]);

function sanitizeList<T>(
  input: unknown,
  fallback: T[],
  mapper: (item: Record<string, unknown>, idx: number) => T | null
): T[] {
  if (!Array.isArray(input)) return fallback;
  return input
    .slice(0, 15)
    .map((entry, idx) =>
      entry && typeof entry === "object" ? mapper(entry as Record<string, unknown>, idx) : null
    )
    .filter((v): v is T => v !== null);
}

// Get current user's upcoming & proposed Knowledge Dates across their groups
router.get("/me/dates", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { rows } = await query(
      `SELECT kd.*,
              p.title AS post_title,
              (
                SELECT COALESCE(json_agg(json_build_object(
                  'id', u.id,
                  'name', u.name,
                  'avatar_color', u.avatar_color,
                  'role', cm2.role
                ) ORDER BY cm2.role ASC, cm2.joined_at ASC), '[]'::json)
                FROM conversation_members cm2
                JOIN users u ON u.id = cm2.user_id
                WHERE cm2.conversation_id = c.id
              ) AS members
       FROM knowledge_dates kd
       JOIN conversations c ON c.id = kd.conversation_id
       JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = $1
       JOIN posts p ON p.id = kd.post_id
       WHERE kd.status IN ('proposed', 'confirmed')
       ORDER BY kd.scheduled_at ASC`,
      [userId]
    );

    res.json({ dates: rows });
  } catch (err) {
    console.error("Fetch dates error:", err);
    res.status(500).json({ error: "Failed to fetch Knowledge Dates." });
  }
});

// Update current user's profile
router.put("/me", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const {
      name,
      headline,
      bio,
      location,
      can_share,
      want_to_learn,
      preferred_languages,
      work_experience,
      education,
      achievements,
      avatar_color,
    } = (req.body || {}) as {
      name?: string;
      headline?: string;
      bio?: string;
      location?: string;
      can_share?: unknown;
      want_to_learn?: unknown;
      preferred_languages?: unknown;
      work_experience?: unknown;
      education?: unknown;
      achievements?: unknown;
      avatar_color?: string;
    };

    const { rows: existingRows } = await query("SELECT * FROM users WHERE id = $1", [userId]);
    const current = existingRows[0];
    if (!current) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const cleanTags = (arr: unknown, fallback: string[]): string[] => {
      if (!Array.isArray(arr)) return fallback;
      return arr
        .map((t) => String(t).trim())
        .filter(Boolean)
        .slice(0, 12);
    };

    const updatedName = name?.trim() ? name.trim() : String(current.name);
    const updatedHeadline = typeof headline === "string" ? headline.trim() : String(current.headline);
    const updatedBio = typeof bio === "string" ? bio.trim() : String(current.bio);
    const updatedLocation = typeof location === "string" ? location.trim() : String(current.location);
    const updatedColor =
      typeof avatar_color === "string" && avatar_color.trim()
        ? avatar_color.trim()
        : String(current.avatar_color);

    const currentShare = safeJsonParse<string[]>(current.can_share, []);
    const currentLearn = safeJsonParse<string[]>(current.want_to_learn, []);
    const currentLanguages = safeJsonParse<string[]>(current.preferred_languages, []);
    const currentWork = safeJsonParse<WorkItem[]>(current.work_experience, []);
    const currentEdu = safeJsonParse<EducationItem[]>(current.education, []);
    const currentAch = safeJsonParse<AchievementItem[]>(current.achievements, []);

    const nextWork = sanitizeList<WorkItem>(work_experience, currentWork, (item, idx) => {
      const role = String(item.role || "").trim();
      const organization = String(item.organization || "").trim();
      if (!role && !organization) return null;
      return {
        id: String(item.id || `work-${Date.now()}-${idx}`),
        role,
        organization,
        period: String(item.period || "").trim(),
        description: String(item.description || "").trim() || undefined,
      };
    });

    const nextEdu = sanitizeList<EducationItem>(education, currentEdu, (item, idx) => {
      const degree = String(item.degree || "").trim();
      const institution = String(item.institution || "").trim();
      if (!degree && !institution) return null;
      return {
        id: String(item.id || `edu-${Date.now()}-${idx}`),
        degree,
        institution,
        period: String(item.period || "").trim(),
        details: String(item.details || "").trim() || undefined,
      };
    });

    const nextAch = sanitizeList<AchievementItem>(achievements, currentAch, (item, idx) => {
      const title = String(item.title || "").trim();
      if (!title) return null;
      const rawKind = String(item.kind || "Achievement") as AchievementKind;
      return {
        id: String(item.id || `ach-${Date.now()}-${idx}`),
        kind: VALID_KINDS.has(rawKind) ? rawKind : "Achievement",
        title,
        context: String(item.context || "").trim() || undefined,
        year: String(item.year || "").trim() || undefined,
      };
    });

    const { rows } = await query(
      `UPDATE users
       SET name = $1,
           headline = $2,
           bio = $3,
           location = $4,
           avatar_color = $5,
           can_share = $6::jsonb,
           want_to_learn = $7::jsonb,
           preferred_languages = $8::jsonb,
           work_experience = $9::jsonb,
           education = $10::jsonb,
           achievements = $11::jsonb
       WHERE id = $12
       RETURNING *`,
      [
        updatedName,
        updatedHeadline,
        updatedBio,
        updatedLocation,
        updatedColor,
        JSON.stringify(cleanTags(can_share, currentShare)),
        JSON.stringify(cleanTags(want_to_learn, currentLearn)),
        JSON.stringify(cleanTags(preferred_languages, currentLanguages)),
        JSON.stringify(nextWork),
        JSON.stringify(nextEdu),
        JSON.stringify(nextAch),
        userId,
      ]
    );

    res.json({ user: formatUser(rows[0]) });
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).json({ error: "Failed to update profile." });
  }
});

function formatFeedbackRow(row: QueryResultRow): HuddleFeedback {
  return {
    id: Number(row.id),
    recipient_id: Number(row.recipient_id),
    reviewer_id: Number(row.reviewer_id),
    post_id: row.post_id ? Number(row.post_id) : null,
    post_title: row.post_title ? String(row.post_title) : null,
    rating: Number(row.rating),
    highlight_tag: String(row.highlight_tag || ""),
    comment: String(row.comment),
    created_at: row.created_at as Date | string,
    reviewer: {
      id: Number(row.reviewer_id),
      name: String(row.reviewer_name),
      headline: String(row.reviewer_headline || ""),
      avatar_color: String(row.reviewer_avatar_color || "#C85A3A"),
    },
  };
}

// Public profile by ID
router.get("/:id", optionalAuth, async (req: Request, res: Response) => {
  try {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId)) {
      res.status(400).json({ error: "Invalid user ID." });
      return;
    }

    const { rows: userRows } = await query("SELECT * FROM users WHERE id = $1", [userId]);
    if (!userRows[0]) {
      res.status(404).json({ error: "User not found" });
      return;
    }

    const user = formatUser(userRows[0]);

    const { rows: hostedRows } = await query(
      `SELECT p.*,
              c.id AS conversation_id,
              COALESCE((
                SELECT COUNT(*)::int
                FROM conversation_members cm
                WHERE cm.conversation_id = c.id AND cm.role = 'member'
              ), 0) AS participant_count,
              (
                SELECT kd.status FROM knowledge_dates kd
                WHERE kd.conversation_id = c.id
                ORDER BY kd.id DESC LIMIT 1
              ) AS date_status
       FROM posts p
       LEFT JOIN conversations c ON c.post_id = p.id
       WHERE p.author_id = $1
       ORDER BY CASE p.status WHEN 'open' THEN 0 WHEN 'matched' THEN 1 ELSE 2 END, p.created_at DESC, p.id DESC`,
      [userId]
    );

    const { rows: participatedRows } = await query(
      `SELECT p.*,
              c.id AS conversation_id,
              COALESCE((
                SELECT COUNT(*)::int
                FROM conversation_members cm2
                WHERE cm2.conversation_id = c.id AND cm2.role = 'member'
              ), 0) AS participant_count,
              (
                SELECT kd.status FROM knowledge_dates kd
                WHERE kd.conversation_id = c.id
                ORDER BY kd.id DESC LIMIT 1
              ) AS date_status,
              h.id AS host_id,
              h.name AS host_name,
              h.headline AS host_headline,
              h.avatar_color AS host_avatar_color
       FROM conversation_members cm
       JOIN conversations c ON c.id = cm.conversation_id
       JOIN posts p ON p.id = c.post_id
       JOIN users h ON h.id = p.author_id
       WHERE cm.user_id = $1 AND cm.role = 'member'
       ORDER BY cm.joined_at DESC, p.created_at DESC`,
      [userId]
    );

    const { rows: confirmedRows } = await query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM knowledge_dates kd
       JOIN conversation_members cm ON cm.conversation_id = kd.conversation_id
       WHERE cm.user_id = $1 AND kd.status = 'confirmed'`,
      [userId]
    );

    const { rows: feedbackRows } = await query(
      `SELECT hf.*,
              p.title AS post_title,
              rev.name AS reviewer_name,
              rev.headline AS reviewer_headline,
              rev.avatar_color AS reviewer_avatar_color
       FROM huddle_feedback hf
       JOIN users rev ON rev.id = hf.reviewer_id
       LEFT JOIN posts p ON p.id = hf.post_id
       WHERE hf.recipient_id = $1
       ORDER BY hf.created_at DESC, hf.id DESC`,
      [userId]
    );

    const hosted_posts = hostedRows.map((r) => ({
      ...formatPost(r)!,
      conversation_id: r.conversation_id ? Number(r.conversation_id) : null,
      participant_count: Number(r.participant_count || 0),
      date_status: r.date_status ? String(r.date_status) : null,
    }));

    const participated_posts = participatedRows.map((r) => ({
      ...formatPost(r)!,
      conversation_id: Number(r.conversation_id),
      participant_count: Number(r.participant_count || 0),
      date_status: r.date_status ? String(r.date_status) : null,
      host: {
        id: Number(r.host_id),
        name: String(r.host_name),
        headline: String(r.host_headline || ""),
        avatar_color: String(r.host_avatar_color || "#C85A3A"),
      },
    }));

    const feedback = feedbackRows.map(formatFeedbackRow);
    const openPosts = hosted_posts.filter((p) => p.status === "open");
    const avgRating =
      feedback.length > 0
        ? Number((feedback.reduce((sum, f) => sum + f.rating, 0) / feedback.length).toFixed(1))
        : null;

    res.json({
      user,
      stats: {
        confirmed_dates: confirmedRows[0].count,
        total_posts: hosted_posts.length,
        open_posts: openPosts.length,
        participated_count: participated_posts.length,
        avg_rating: avgRating,
        feedback_count: feedback.length,
      },
      posts: openPosts,
      hosted_posts,
      participated_posts,
      feedback,
    });
  } catch (err) {
    console.error("Get profile error:", err);
    res.status(500).json({ error: "Failed to fetch profile." });
  }
});

// Leave feedback on a user's past Huddle / idea
router.post("/:id/feedback", requireAuth, async (req: Request, res: Response) => {
  try {
    const recipientId = Number(req.params.id);
    const reviewerId = req.user!.id;
    if (!Number.isInteger(recipientId)) {
      res.status(400).json({ error: "Invalid user ID." });
      return;
    }
    if (recipientId === reviewerId) {
      res.status(400).json({ error: "You cannot leave feedback on your own profile." });
      return;
    }

    const { rows: recipientRows } = await query("SELECT id FROM users WHERE id = $1", [recipientId]);
    if (!recipientRows[0]) {
      res.status(404).json({ error: "User not found." });
      return;
    }

    const { post_id, rating = 5, highlight_tag = "", comment } = (req.body || {}) as {
      post_id?: number | string | null;
      rating?: number | string;
      highlight_tag?: string;
      comment?: string;
    };

    const parsedRating = Number(rating);
    const numericRating =
      Number.isInteger(parsedRating) && parsedRating >= 1 && parsedRating <= 5 ? parsedRating : 5;

    const cleanComment = typeof comment === "string" ? comment.trim() : "";
    if (!cleanComment) {
      res.status(400).json({ error: "Please share a short note about how they performed." });
      return;
    }

    let resolvedPostId: number | null = null;
    let resolvedPostTitle: string | null = null;
    if (post_id !== undefined && post_id !== null && String(post_id).trim() !== "") {
      const pid = Number(post_id);
      if (!Number.isInteger(pid)) {
        res.status(400).json({ error: "Invalid Huddle post selection." });
        return;
      }
      const { rows: postRows } = await query(
        `SELECT p.id, p.title
         FROM posts p
         LEFT JOIN conversations c ON c.post_id = p.id
         LEFT JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = $2
         WHERE p.id = $1 AND (p.author_id = $2 OR cm.user_id = $2)`,
        [pid, recipientId]
      );
      if (!postRows[0]) {
        res.status(400).json({ error: "Selected Huddle does not belong to this member." });
        return;
      }
      resolvedPostId = Number(postRows[0].id);
      resolvedPostTitle = String(postRows[0].title);
    }

    const cleanTag = typeof highlight_tag === "string" ? highlight_tag.trim().slice(0, 40) : "";

    const { rows: inserted } = await query(
      `INSERT INTO huddle_feedback (recipient_id, reviewer_id, post_id, rating, highlight_tag, comment)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING *`,
      [recipientId, reviewerId, resolvedPostId, numericRating, cleanTag, cleanComment]
    );

    const feedback = formatFeedbackRow({
      ...inserted[0],
      post_title: resolvedPostTitle,
      reviewer_name: req.user!.name,
      reviewer_headline: req.user!.headline,
      reviewer_avatar_color: req.user!.avatar_color,
    });

    res.status(201).json({ feedback });
  } catch (err) {
    console.error("Create feedback error:", err);
    res.status(500).json({ error: "Failed to submit feedback." });
  }
});

// Delete feedback written by the current user
router.delete("/:id/feedback/:feedbackId", requireAuth, async (req: Request, res: Response) => {
  try {
    const recipientId = Number(req.params.id);
    const feedbackId = Number(req.params.feedbackId);
    if (!Number.isInteger(recipientId) || !Number.isInteger(feedbackId)) {
      res.status(400).json({ error: "Invalid ID." });
      return;
    }

    const { rows } = await query(
      "SELECT * FROM huddle_feedback WHERE id = $1 AND recipient_id = $2",
      [feedbackId, recipientId]
    );
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ error: "Feedback not found." });
      return;
    }
    if (Number(existing.reviewer_id) !== req.user!.id) {
      res.status(403).json({ error: "You can only delete feedback you wrote." });
      return;
    }

    await query("DELETE FROM huddle_feedback WHERE id = $1", [feedbackId]);
    res.json({ ok: true });
  } catch (err) {
    console.error("Delete feedback error:", err);
    res.status(500).json({ error: "Failed to delete feedback." });
  }
});

export default router;
