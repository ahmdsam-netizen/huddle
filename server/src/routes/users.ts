import express, { type Request, type Response } from "express";
import { formatPost, formatUser, query, safeJsonParse } from "../db.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";

const router = express.Router();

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
    const { name, headline, bio, location, can_share, want_to_learn, avatar_color } =
      (req.body || {}) as {
        name?: string;
        headline?: string;
        bio?: string;
        location?: string;
        can_share?: unknown;
        want_to_learn?: unknown;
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

    const { rows } = await query(
      `UPDATE users
       SET name = $1, headline = $2, bio = $3, location = $4, avatar_color = $5, can_share = $6::jsonb, want_to_learn = $7::jsonb
       WHERE id = $8
       RETURNING *`,
      [
        updatedName,
        updatedHeadline,
        updatedBio,
        updatedLocation,
        updatedColor,
        JSON.stringify(cleanTags(can_share, currentShare)),
        JSON.stringify(cleanTags(want_to_learn, currentLearn)),
        userId,
      ]
    );

    res.json({ user: formatUser(rows[0]) });
  } catch (err) {
    console.error("Update profile error:", err);
    res.status(500).json({ error: "Failed to update profile." });
  }
});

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
    const { rows: postRows } = await query(
      "SELECT * FROM posts WHERE author_id = $1 AND status = 'open' ORDER BY created_at DESC",
      [userId]
    );

    const { rows: confirmedRows } = await query<{ count: number }>(
      `SELECT COUNT(*)::int AS count
       FROM knowledge_dates kd
       JOIN conversation_members cm ON cm.conversation_id = kd.conversation_id
       WHERE cm.user_id = $1 AND kd.status = 'confirmed'`,
      [userId]
    );

    const { rows: totalPostsRows } = await query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM posts WHERE author_id = $1",
      [userId]
    );

    res.json({
      user,
      stats: {
        confirmed_dates: confirmedRows[0].count,
        total_posts: totalPostsRows[0].count,
      },
      posts: postRows.map((r) => formatPost(r)).filter(Boolean),
    });
  } catch (err) {
    console.error("Get profile error:", err);
    res.status(500).json({ error: "Failed to fetch profile." });
  }
});

export default router;
