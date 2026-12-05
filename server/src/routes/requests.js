import express from "express";
import db, { formatPost, safeJsonParse } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

// Submit a casual "Count Me In" request on a post
router.post("/posts/:postId/requests", requireAuth, (req, res) => {
  const postId = Number(req.params.postId);
  const { note = "" } = req.body || {};

  const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(postId);
  if (!post) {
    return res.status(404).json({ error: "Post not found." });
  }
  if (post.author_id === req.user.id) {
    return res.status(400).json({ error: "You cannot request your own post." });
  }
  if (post.status !== "open") {
    return res.status(400).json({ error: "This Knowledge Date post is no longer accepting requests." });
  }

  const existing = db
    .prepare("SELECT * FROM huddle_requests WHERE post_id = ? AND requester_id = ?")
    .get(postId, req.user.id);

  if (existing) {
    return res.status(409).json({
      error: "You have already sent a Count Me In request for this post.",
      request: existing,
    });
  }

  const result = db
    .prepare(
      `INSERT INTO huddle_requests (post_id, requester_id, note, status)
       VALUES (?, ?, ?, 'pending')`
    )
    .run(postId, req.user.id, note.trim());

  const created = db.prepare("SELECT * FROM huddle_requests WHERE id = ?").get(result.lastInsertRowid);

  const io = req.app.get("io");
  if (io) {
    io.to(`user:${post.author_id}`).emit("request:created", {
      post_id: postId,
      request_id: created.id,
      requester_name: req.user.name,
    });
  }

  res.status(201).json({ request: created });
});

// Outgoing requests made by the current user
router.get("/requests/outgoing", requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT hr.*,
              p.title AS post_title,
              p.description AS post_description,
              p.tags AS post_tags,
              p.format AS post_format,
              p.location_or_link AS post_location_or_link,
              p.availability AS post_availability,
              p.status AS post_status,
              u.id AS host_id,
              u.name AS host_name,
              u.headline AS host_headline,
              u.avatar_color AS host_avatar_color,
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
       JOIN posts p ON p.id = hr.post_id
       JOIN users u ON u.id = p.author_id
       LEFT JOIN conversations c ON c.request_id = hr.id
       WHERE hr.requester_id = ?
       ORDER BY hr.created_at DESC, hr.id DESC`
    )
    .all(req.user.id);

  const requests = rows.map((r) => ({
    id: r.id,
    post_id: r.post_id,
    note: r.note,
    status: r.status,
    created_at: r.created_at,
    conversation_id: r.conversation_id || null,
    date_status: r.date_status || null,
    date_scheduled_at: r.date_scheduled_at || null,
    post: {
      id: r.post_id,
      title: r.post_title,
      description: r.post_description,
      tags: safeJsonParse(r.post_tags, []),
      format: r.post_format,
      location_or_link: r.post_location_or_link,
      availability: r.post_availability,
      status: r.post_status,
    },
    host: {
      id: r.host_id,
      name: r.host_name,
      headline: r.host_headline,
      avatar_color: r.host_avatar_color,
    },
  }));

  res.json({ requests });
});

// Host approves or passes on an incoming request
router.patch("/requests/:id/respond", requireAuth, (req, res) => {
  const requestId = Number(req.params.id);
  const { action } = req.body || {};

  if (!["approve", "pass"].includes(action)) {
    return res.status(400).json({ error: "Action must be 'approve' or 'pass'." });
  }

  const row = db
    .prepare(
      `SELECT hr.*, p.author_id, p.title AS post_title, u.name AS requester_name
       FROM huddle_requests hr
       JOIN posts p ON p.id = hr.post_id
       JOIN users u ON u.id = hr.requester_id
       WHERE hr.id = ?`
    )
    .get(requestId);

  if (!row) {
    return res.status(404).json({ error: "Request not found." });
  }
  if (row.author_id !== req.user.id) {
    return res.status(403).json({ error: "Only the post author can respond to this request." });
  }

  const nextStatus = action === "approve" ? "approved" : "passed";
  let conversationId = null;

  const respondTx = db.transaction(() => {
    db.prepare(
      `UPDATE huddle_requests SET status = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(nextStatus, requestId);

    if (nextStatus === "approved") {
      const existingConvo = db
        .prepare("SELECT id FROM conversations WHERE request_id = ?")
        .get(requestId);

      if (existingConvo) {
        conversationId = existingConvo.id;
      } else {
        const convoRes = db
          .prepare(
            `INSERT INTO conversations (post_id, request_id, host_id, guest_id)
             VALUES (?, ?, ?, ?)`
          )
          .run(row.post_id, requestId, row.author_id, row.requester_id);

        conversationId = Number(convoRes.lastInsertRowid);

        db.prepare(
          `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
           VALUES (?, NULL, ?, 'system', '{}')`
        ).run(
          conversationId,
          `${req.user.name} approved ${row.requester_name}'s "Count Me In" request! Say hello and lock in your Knowledge Date.`
        );
      }
    }
  });

  respondTx();

  const io = req.app.get("io");
  if (io) {
    const payload = {
      request_id: requestId,
      post_id: row.post_id,
      status: nextStatus,
      conversation_id: conversationId,
    };
    io.to(`user:${row.requester_id}`).emit("request:updated", payload);
    io.to(`user:${row.author_id}`).emit("request:updated", payload);
    if (conversationId) {
      io.to(`user:${row.requester_id}`).emit("conversation:created", { conversation_id: conversationId });
      io.to(`user:${row.author_id}`).emit("conversation:created", { conversation_id: conversationId });
    }
  }

  res.json({
    id: requestId,
    status: nextStatus,
    conversation_id: conversationId,
  });
});

export default router;
