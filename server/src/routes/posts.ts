import express, { type Request, type Response } from "express";
import { formatPost, query, safeJsonParse } from "../db.js";
import { emitSocketEvent } from "../lib/socketClient.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

// My Posts: host's own posts + incoming requests + shared post group conversation
router.get("/mine", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { rows: postRows } = await query(
      `SELECT p.*,
              c.id AS group_conversation_id,
              (
                SELECT kd.status FROM knowledge_dates kd
                WHERE kd.conversation_id = c.id
                ORDER BY kd.id DESC LIMIT 1
              ) AS date_status,
              (
                SELECT kd.scheduled_at FROM knowledge_dates kd
                WHERE kd.conversation_id = c.id
                ORDER BY kd.id DESC LIMIT 1
              ) AS date_scheduled_at
       FROM posts p
       LEFT JOIN conversations c ON c.post_id = p.id
       WHERE p.author_id = $1
       ORDER BY p.created_at DESC, p.id DESC`,
      [userId]
    );

    const posts = await Promise.all(
      postRows.map(async (p) => {
        const { rows: reqRows } = await query(
          `SELECT hr.*,
                  u.name AS requester_name,
                  u.headline AS requester_headline,
                  u.bio AS requester_bio,
                  u.avatar_color AS requester_avatar_color,
                  u.location AS requester_location,
                  u.can_share AS requester_can_share,
                  u.want_to_learn AS requester_want_to_learn,
                  c.id AS conversation_id,
                  (
                    SELECT kd.status FROM knowledge_dates kd
                    WHERE kd.conversation_id = c.id
                    ORDER BY kd.id DESC LIMIT 1
                  ) AS date_status,
                  (
                    SELECT kd.scheduled_at FROM knowledge_dates kd
                    WHERE kd.conversation_id = c.id
                    ORDER BY kd.id DESC LIMIT 1
                  ) AS date_scheduled_at
           FROM huddle_requests hr
           JOIN users u ON u.id = hr.requester_id
           LEFT JOIN conversations c ON c.post_id = hr.post_id
           WHERE hr.post_id = $1
           ORDER BY
             CASE hr.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
             hr.created_at DESC`,
          [p.id]
        );

        const requests = reqRows.map((r) => ({
          id: Number(r.id),
          post_id: Number(r.post_id),
          note: String(r.note || ""),
          status: String(r.status),
          created_at: r.created_at,
          conversation_id: r.status === "approved" && r.conversation_id ? Number(r.conversation_id) : null,
          date_status: r.date_status ? String(r.date_status) : null,
          date_scheduled_at: r.date_scheduled_at ? String(r.date_scheduled_at) : null,
          requester: {
            id: Number(r.requester_id),
            name: String(r.requester_name),
            headline: String(r.requester_headline || ""),
            bio: String(r.requester_bio || ""),
            avatar_color: String(r.requester_avatar_color),
            location: String(r.requester_location || ""),
            can_share: safeJsonParse<string[]>(r.requester_can_share, []),
            want_to_learn: safeJsonParse<string[]>(r.requester_want_to_learn, []),
          },
        }));

        return {
          ...formatPost(p)!,
          group_conversation_id: p.group_conversation_id ? Number(p.group_conversation_id) : null,
          date_status: p.date_status ? String(p.date_status) : null,
          date_scheduled_at: p.date_scheduled_at ? String(p.date_scheduled_at) : null,
          requests,
        };
      })
    );

    res.json({ posts });
  } catch (err) {
    console.error("My posts error:", err);
    res.status(500).json({ error: "Failed to load your posts." });
  }
});

// List huddles marked as interesting or not_interesting by the current user
router.get("/interests", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { rows } = await query(
      `SELECT hi.post_id,
              hi.preference,
              hi.updated_at AS marked_at,
              p.title,
              p.description,
              p.format,
              p.interaction_type,
              p.tags,
              p.status,
              p.created_at,
              u.id AS author_id,
              u.name AS author_name,
              u.avatar_color AS author_avatar_color,
              u.headline AS author_headline
       FROM huddle_interests hi
       JOIN posts p ON p.id = hi.post_id
       JOIN users u ON u.id = p.author_id
       WHERE hi.user_id = $1
       ORDER BY hi.updated_at DESC, hi.id DESC`,
      [userId]
    );

    const interests = rows.map((r) => ({
      post_id: Number(r.post_id),
      preference: String(r.preference) as "interesting" | "not_interesting",
      marked_at: r.marked_at,
      post: {
        id: Number(r.post_id),
        title: String(r.title),
        description: String(r.description),
        format: String(r.format),
        interaction_type: String(r.interaction_type || "learn"),
        tags: safeJsonParse<string[]>(r.tags, []),
        status: String(r.status),
        created_at: r.created_at,
        author: {
          id: Number(r.author_id),
          name: String(r.author_name),
          avatar_color: String(r.author_avatar_color),
          headline: String(r.author_headline || ""),
        },
      },
    }));

    res.json({ interests });
  } catch (err) {
    console.error("Load interests error:", err);
    res.status(500).json({ error: "Failed to load marked huddles." });
  }
});

// Mark or unmark a huddle as interesting / not_interesting for feed personalization
router.put("/:id/interest", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const postId = Number(req.params.id);
    if (!Number.isInteger(postId)) {
      res.status(400).json({ error: "Invalid post ID." });
      return;
    }

    const { preference } = (req.body || {}) as { preference?: string | null };
    if (
      preference !== null &&
      preference !== undefined &&
      !["interesting", "not_interesting"].includes(preference)
    ) {
      res.status(400).json({
        error: "Preference must be 'interesting', 'not_interesting', or null.",
      });
      return;
    }

    const { rows: postRows } = await query("SELECT id FROM posts WHERE id = $1", [postId]);
    if (!postRows[0]) {
      res.status(404).json({ error: "Post not found." });
      return;
    }

    if (!preference) {
      await query("DELETE FROM huddle_interests WHERE post_id = $1 AND user_id = $2", [
        postId,
        userId,
      ]);
      res.json({ post_id: postId, preference: null });
      return;
    }

    await query(
      `INSERT INTO huddle_interests (post_id, user_id, preference)
       VALUES ($1, $2, $3)
       ON CONFLICT (post_id, user_id)
       DO UPDATE SET preference = EXCLUDED.preference, updated_at = NOW()`,
      [postId, userId, preference]
    );

    res.json({ post_id: postId, preference });
  } catch (err) {
    console.error("Update interest error:", err);
    res.status(500).json({ error: "Failed to update huddle preference." });
  }
});

// Create a new Huddle post
router.post("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const {
      title,
      description,
      tags = [],
      format = "virtual",
      interaction_type,
      location_or_link = "",
      availability = "",
      max_members = 6,
    } = (req.body || {}) as {
      title?: string;
      description?: string;
      tags?: unknown;
      format?: string;
      interaction_type?: string;
      location_or_link?: string;
      availability?: string;
      max_members?: unknown;
    };

    if (!title?.trim() || !description?.trim()) {
      res.status(400).json({ error: "Topic title and description are required." });
      return;
    }

    if (!interaction_type || !["learn", "teach", "debate", "ask"].includes(interaction_type)) {
      res.status(400).json({
        error: "Please choose an interaction type ('learn', 'teach', 'debate', or 'ask').",
      });
      return;
    }

    if (!availability?.trim()) {
      res.status(400).json({ error: "Preferred date and time is required." });
      return;
    }

    if (format && !["in-person", "virtual"].includes(format)) {
      res.status(400).json({ error: "Format must be either 'virtual' or 'in-person'." });
      return;
    }

    const parsedMax = Number(max_members ?? 6);
    if (!Number.isInteger(parsedMax) || parsedMax < 2 || parsedMax > 6) {
      res.status(400).json({ error: "Max people in a Huddle must be between 2 and 6." });
      return;
    }

    const validFormat = format === "in-person" ? "in-person" : "virtual";
    const cleanTags = Array.isArray(tags)
      ? tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
      : [];

    const { rows } = await query(
      `INSERT INTO posts (author_id, title, description, tags, format, interaction_type, location_or_link, availability, max_members)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        userId,
        title.trim(),
        description.trim(),
        JSON.stringify(cleanTags),
        validFormat,
        interaction_type,
        location_or_link.trim(),
        availability.trim(),
        parsedMax,
      ]
    );

    const post = formatPost(rows[0]);
    if (post) {
      void emitSocketEvent("post:updated", { post_id: post.id, action: "created" });
    }
    res.status(201).json({ post });
  } catch (err) {
    console.error("Create post error:", err);
    res.status(500).json({ error: "Failed to create post." });
  }
});

// Update post (or toggle open/closed)
router.patch("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const postId = Number(req.params.id);
    if (!Number.isInteger(postId)) {
      res.status(400).json({ error: "Invalid post ID." });
      return;
    }

    const { rows: existingRows } = await query("SELECT * FROM posts WHERE id = $1", [postId]);
    const existing = existingRows[0];
    if (!existing) {
      res.status(404).json({ error: "Post not found" });
      return;
    }
    if (existing.author_id !== userId) {
      res.status(403).json({ error: "Only the post author can edit this post." });
      return;
    }

    const {
      title,
      description,
      tags,
      format,
      interaction_type,
      location_or_link,
      availability,
      status,
      max_members,
    } = (req.body || {}) as {
      title?: string;
      description?: string;
      tags?: unknown;
      format?: string;
      interaction_type?: string;
      location_or_link?: string;
      availability?: string;
      status?: string;
      max_members?: unknown;
    };

    const { rows: approvedCountRows } = await query<{ cnt: number }>(
      "SELECT COUNT(*)::int AS cnt FROM huddle_requests WHERE post_id = $1 AND status = 'approved'",
      [postId]
    );
    const currentMemberCount = Number(approvedCountRows[0]?.cnt || 0) + 1;

    let nextMaxMembers = Number(existing.max_members || 6);
    if (max_members !== undefined) {
      const parsedMax = Number(max_members);
      if (!Number.isInteger(parsedMax) || parsedMax < 2 || parsedMax > 6) {
        res.status(400).json({ error: "Max people in a Huddle must be between 2 and 6." });
        return;
      }
      if (parsedMax < currentMemberCount) {
        res.status(400).json({
          error: `Max people cannot be less than the current ${currentMemberCount} members in the group.`,
        });
        return;
      }
      nextMaxMembers = parsedMax;
    }

    const nextTitle = title?.trim() ? title.trim() : String(existing.title);
    const nextDesc = description?.trim() ? description.trim() : String(existing.description);
    const nextTags = Array.isArray(tags)
      ? JSON.stringify(tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6))
      : JSON.stringify(safeJsonParse<string[]>(existing.tags, []));
    const nextFormat =
      format && ["in-person", "virtual"].includes(format)
        ? format
        : String(existing.format);
    const nextInteractionType =
      interaction_type && ["learn", "teach", "debate", "ask"].includes(interaction_type)
        ? interaction_type
        : String(existing.interaction_type || "learn");
    const nextLoc =
      typeof location_or_link === "string"
        ? location_or_link.trim()
        : String(existing.location_or_link);
    const nextAvail =
      typeof availability === "string" ? availability.trim() : String(existing.availability);
    let nextStatus =
      status && ["open", "matched", "closed"].includes(status) ? status : String(existing.status);

    if (nextStatus === "open" && currentMemberCount >= nextMaxMembers) {
      res.status(400).json({
        error: `This Huddle is already full (${currentMemberCount}/${nextMaxMembers} people).`,
      });
      return;
    }
    if (currentMemberCount >= nextMaxMembers) {
      nextStatus = "closed";
    }

    const { rows } = await query(
      `UPDATE posts
       SET title = $1, description = $2, tags = $3::jsonb, format = $4, interaction_type = $5, location_or_link = $6, availability = $7, status = $8, max_members = $9
       WHERE id = $10
       RETURNING *`,
      [
        nextTitle,
        nextDesc,
        nextTags,
        nextFormat,
        nextInteractionType,
        nextLoc,
        nextAvail,
        nextStatus,
        nextMaxMembers,
        postId,
      ]
    );

    const post = formatPost(rows[0]);
    if (post) {
      void emitSocketEvent("post:updated", { post_id: post.id, status: post.status, action: "updated" });
    }
    res.json({ post });
  } catch (err) {
    console.error("Update post error:", err);
    res.status(500).json({ error: "Failed to update post." });
  }
});

// Delete post
router.delete("/:id", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const postId = Number(req.params.id);
    if (!Number.isInteger(postId)) {
      res.status(400).json({ error: "Invalid post ID." });
      return;
    }

    const { rows } = await query("SELECT * FROM posts WHERE id = $1", [postId]);
    const existing = rows[0];
    if (!existing) {
      res.status(404).json({ error: "Post not found" });
      return;
    }
    if (existing.author_id !== userId) {
      res.status(403).json({ error: "Only the post author can delete this post." });
      return;
    }

    await query("DELETE FROM posts WHERE id = $1", [postId]);
    void emitSocketEvent("post:updated", { post_id: postId, action: "deleted" });
    res.json({ ok: true });
  } catch (err) {
    console.error("Delete post error:", err);
    res.status(500).json({ error: "Failed to delete post." });
  }
});

export default router;
