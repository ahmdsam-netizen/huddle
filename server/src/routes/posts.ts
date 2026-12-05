import express, { type Request, type Response } from "express";
import { formatPost, query, safeJsonParse } from "../db.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";

const router = express.Router();

// Feed: list open posts (with optional search, tag, format filters)
router.get("/", optionalAuth, async (req: Request, res: Response) => {
  try {
    const search = typeof req.query.search === "string" ? req.query.search : "";
    const tag = typeof req.query.tag === "string" ? req.query.tag : "";
    const format = typeof req.query.format === "string" ? req.query.format : "";
    const status = typeof req.query.status === "string" ? req.query.status : "open";

    let sql = `
      SELECT p.*,
             u.name AS author_name,
             u.headline AS author_headline,
             u.avatar_color AS author_avatar_color,
             u.location AS author_location,
             c.id AS group_conversation_id,
             (SELECT COUNT(*)::int FROM huddle_requests hr WHERE hr.post_id = p.id) AS request_count,
             (SELECT COUNT(*)::int FROM huddle_requests hr WHERE hr.post_id = p.id AND hr.status = 'approved') AS approved_count
      FROM posts p
      JOIN users u ON u.id = p.author_id
      LEFT JOIN conversations c ON c.post_id = p.id
      WHERE 1=1
    `;
    const params: unknown[] = [];

    if (status && status !== "all") {
      params.push(status);
      sql += ` AND p.status = $${params.length}`;
    }

    if (format && ["in-person", "virtual", "either"].includes(format)) {
      params.push(format);
      sql += ` AND p.format = $${params.length}`;
    }

    if (search.trim()) {
      params.push(`%${search.trim()}%`);
      const idx = params.length;
      sql += ` AND (p.title ILIKE $${idx} OR p.description ILIKE $${idx} OR p.tags::text ILIKE $${idx} OR u.name ILIKE $${idx})`;
    }

    sql += " ORDER BY p.created_at DESC, p.id DESC";

    let { rows } = await query(sql, params);

    if (tag.trim()) {
      const needle = tag.trim().toLowerCase();
      rows = rows.filter((row) =>
        safeJsonParse<string[]>(row.tags, []).some((t) => t.toLowerCase() === needle)
      );
    }

    const myReqMap = new Map<
      number,
      { id: number; status: string; note: string; conversation_id: number | null }
    >();
    if (req.user) {
      const { rows: myReqs } = await query(
        `SELECT hr.*, c.id AS conversation_id
         FROM huddle_requests hr
         LEFT JOIN conversations c ON c.post_id = hr.post_id
         WHERE hr.requester_id = $1`,
        [req.user.id]
      );
      for (const r of myReqs) {
        myReqMap.set(Number(r.post_id), {
          id: Number(r.id),
          status: String(r.status),
          note: String(r.note || ""),
          conversation_id: r.status === "approved" && r.conversation_id ? Number(r.conversation_id) : null,
        });
      }
    }

    const posts = rows.map((row) => ({
      ...formatPost(row)!,
      author: {
        id: Number(row.author_id),
        name: String(row.author_name),
        headline: String(row.author_headline || ""),
        avatar_color: String(row.author_avatar_color),
        location: String(row.author_location || ""),
      },
      group_conversation_id: row.group_conversation_id ? Number(row.group_conversation_id) : null,
      request_count: Number(row.request_count),
      approved_count: Number(row.approved_count),
      my_request: myReqMap.get(Number(row.id)) || null,
    }));

    res.json({ posts });
  } catch (err) {
    console.error("Feed error:", err);
    res.status(500).json({ error: "Failed to load feed posts." });
  }
});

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

// Create a new Knowledge Date post
router.post("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const {
      title,
      description,
      tags = [],
      format = "virtual",
      location_or_link = "",
      availability = "",
      max_members = 6,
    } = (req.body || {}) as {
      title?: string;
      description?: string;
      tags?: unknown;
      format?: string;
      location_or_link?: string;
      availability?: string;
      max_members?: unknown;
    };

    if (!title?.trim() || !description?.trim()) {
      res.status(400).json({ error: "Topic title and description are required." });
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
      `INSERT INTO posts (author_id, title, description, tags, format, location_or_link, availability, max_members)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)
       RETURNING *`,
      [
        userId,
        title.trim(),
        description.trim(),
        JSON.stringify(cleanTags),
        validFormat,
        location_or_link.trim(),
        availability.trim(),
        parsedMax,
      ]
    );

    res.status(201).json({ post: formatPost(rows[0]) });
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

    const { title, description, tags, format, location_or_link, availability, status, max_members } =
      (req.body || {}) as {
        title?: string;
        description?: string;
        tags?: unknown;
        format?: string;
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
       SET title = $1, description = $2, tags = $3::jsonb, format = $4, location_or_link = $5, availability = $6, status = $7, max_members = $8
       WHERE id = $9
       RETURNING *`,
      [nextTitle, nextDesc, nextTags, nextFormat, nextLoc, nextAvail, nextStatus, nextMaxMembers, postId]
    );

    res.json({ post: formatPost(rows[0]) });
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
    res.json({ ok: true });
  } catch (err) {
    console.error("Delete post error:", err);
    res.status(500).json({ error: "Failed to delete post." });
  }
});

export default router;
