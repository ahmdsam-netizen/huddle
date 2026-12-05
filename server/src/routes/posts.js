import express from "express";
import db, { formatPost, safeJsonParse } from "../db.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";

const router = express.Router();

// Feed: list open posts (with optional search, tag, format filters)
router.get("/", optionalAuth, (req, res) => {
  const { search = "", tag = "", format = "", status = "open" } = req.query;

  let query = `
    SELECT p.*,
           u.name AS author_name,
           u.headline AS author_headline,
           u.avatar_color AS author_avatar_color,
           u.location AS author_location,
           (SELECT COUNT(*) FROM huddle_requests hr WHERE hr.post_id = p.id) AS request_count,
           (SELECT COUNT(*) FROM huddle_requests hr WHERE hr.post_id = p.id AND hr.status = 'approved') AS approved_count
    FROM posts p
    JOIN users u ON u.id = p.author_id
    WHERE 1=1
  `;
  const params = [];

  if (status && status !== "all") {
    query += " AND p.status = ?";
    params.push(status);
  }

  if (format && ["in-person", "virtual", "either"].includes(format)) {
    query += " AND p.format = ?";
    params.push(format);
  }

  if (search && search.trim()) {
    const like = `%${search.trim()}%`;
    query += " AND (p.title LIKE ? OR p.description LIKE ? OR p.tags LIKE ? OR u.name LIKE ?)";
    params.push(like, like, like, like);
  }

  query += " ORDER BY p.created_at DESC, p.id DESC";

  let rows = db.prepare(query).all(...params);

  // Filter by exact tag (case-insensitive) in JS for clean JSON matching
  if (tag && tag.trim()) {
    const needle = tag.trim().toLowerCase();
    rows = rows.filter((row) =>
      safeJsonParse(row.tags, []).some((t) => t.toLowerCase() === needle)
    );
  }

  // Map current user's request status if authenticated
  let myReqMap = new Map();
  if (req.user) {
    const myReqs = db
      .prepare(
        `SELECT hr.*, c.id AS conversation_id
         FROM huddle_requests hr
         LEFT JOIN conversations c ON c.request_id = hr.id
         WHERE hr.requester_id = ?`
      )
      .all(req.user.id);
    for (const r of myReqs) {
      myReqMap.set(r.post_id, {
        id: r.id,
        status: r.status,
        note: r.note,
        conversation_id: r.conversation_id || null,
      });
    }
  }

  const posts = rows.map((row) => ({
    ...formatPost(row),
    author: {
      id: row.author_id,
      name: row.author_name,
      headline: row.author_headline,
      avatar_color: row.author_avatar_color,
      location: row.author_location,
    },
    request_count: row.request_count,
    approved_count: row.approved_count,
    my_request: myReqMap.get(row.id) || null,
  }));

  res.json({ posts });
});

// My Posts: host's own posts + incoming requests for each post
router.get("/mine", requireAuth, (req, res) => {
  const postRows = db
    .prepare("SELECT * FROM posts WHERE author_id = ? ORDER BY created_at DESC, id DESC")
    .all(req.user.id);

  const reqStmt = db.prepare(`
    SELECT hr.*,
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
    LEFT JOIN conversations c ON c.request_id = hr.id
    WHERE hr.post_id = ?
    ORDER BY
      CASE hr.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
      hr.created_at DESC
  `);

  const posts = postRows.map((p) => {
    const requests = reqStmt.all(p.id).map((r) => ({
      id: r.id,
      post_id: r.post_id,
      note: r.note,
      status: r.status,
      created_at: r.created_at,
      conversation_id: r.conversation_id || null,
      date_status: r.date_status || null,
      date_scheduled_at: r.date_scheduled_at || null,
      requester: {
        id: r.requester_id,
        name: r.requester_name,
        headline: r.requester_headline,
        bio: r.requester_bio,
        avatar_color: r.requester_avatar_color,
        location: r.requester_location,
        can_share: safeJsonParse(r.requester_can_share, []),
        want_to_learn: safeJsonParse(r.requester_want_to_learn, []),
      },
    }));

    return {
      ...formatPost(p),
      requests,
    };
  });

  res.json({ posts });
});

// Create a new Knowledge Date post
router.post("/", requireAuth, (req, res) => {
  const {
    title,
    description,
    tags = [],
    format = "either",
    location_or_link = "",
    availability = "",
  } = req.body || {};

  if (!title?.trim() || !description?.trim()) {
    return res.status(400).json({ error: "Topic title and description are required." });
  }

  const validFormat = ["in-person", "virtual", "either"].includes(format) ? format : "either";
  const cleanTags = Array.isArray(tags)
    ? tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6)
    : [];

  const result = db
    .prepare(
      `INSERT INTO posts (author_id, title, description, tags, format, location_or_link, availability)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user.id,
      title.trim(),
      description.trim(),
      JSON.stringify(cleanTags),
      validFormat,
      location_or_link.trim(),
      availability.trim()
    );

  const post = formatPost(db.prepare("SELECT * FROM posts WHERE id = ?").get(result.lastInsertRowid));
  res.status(201).json({ post });
});

// Update post (or toggle open/closed)
router.patch("/:id", requireAuth, (req, res) => {
  const postId = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM posts WHERE id = ?").get(postId);
  if (!existing) return res.status(404).json({ error: "Post not found" });
  if (existing.author_id !== req.user.id) {
    return res.status(403).json({ error: "Only the post author can edit this post." });
  }

  const { title, description, tags, format, location_or_link, availability, status } = req.body || {};

  const nextTitle = title?.trim() ? title.trim() : existing.title;
  const nextDesc = description?.trim() ? description.trim() : existing.description;
  const nextTags = Array.isArray(tags)
    ? JSON.stringify(tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 6))
    : existing.tags;
  const nextFormat = ["in-person", "virtual", "either"].includes(format) ? format : existing.format;
  const nextLoc = typeof location_or_link === "string" ? location_or_link.trim() : existing.location_or_link;
  const nextAvail = typeof availability === "string" ? availability.trim() : existing.availability;
  const nextStatus = ["open", "matched", "closed"].includes(status) ? status : existing.status;

  db.prepare(
    `UPDATE posts
     SET title = ?, description = ?, tags = ?, format = ?, location_or_link = ?, availability = ?, status = ?
     WHERE id = ?`
  ).run(nextTitle, nextDesc, nextTags, nextFormat, nextLoc, nextAvail, nextStatus, postId);

  const updated = formatPost(db.prepare("SELECT * FROM posts WHERE id = ?").get(postId));
  res.json({ post: updated });
});

// Delete post
router.delete("/:id", requireAuth, (req, res) => {
  const postId = Number(req.params.id);
  const existing = db.prepare("SELECT * FROM posts WHERE id = ?").get(postId);
  if (!existing) return res.status(404).json({ error: "Post not found" });
  if (existing.author_id !== req.user.id) {
    return res.status(403).json({ error: "Only the post author can delete this post." });
  }

  db.prepare("DELETE FROM posts WHERE id = ?").run(postId);
  res.json({ ok: true });
});

export default router;
