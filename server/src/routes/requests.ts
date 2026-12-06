import express, { type Request, type Response } from "express";
import { query, safeJsonParse, withTransaction } from "../db.js";
import { emitSocketEvent, emitSocketEvents, type SocketEmitItem } from "../lib/socketClient.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

const MAX_PENDING_REQUESTS_PER_HUDDLE = 20;

// Submit a casual "Count Me In" request on a post
router.post("/posts/:postId/requests", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const postId = Number(req.params.postId);
    if (!Number.isInteger(postId)) {
      res.status(400).json({ error: "Invalid post ID." });
      return;
    }
    const { note = "" } = (req.body || {}) as { note?: string };

    let postAuthorId = 0;
    let errorResponse: { status: number; body: Record<string, unknown> } | null = null;
    let created: Record<string, unknown> | null = null;

    await withTransaction(async (client) => {
      const { rows: postRows } = await client.query(
        "SELECT * FROM posts WHERE id = $1 FOR UPDATE",
        [postId]
      );
      const post = postRows[0];
      if (!post) {
        errorResponse = { status: 404, body: { error: "Post not found." } };
        return;
      }
      postAuthorId = Number(post.author_id);
      if (post.author_id === userId) {
        errorResponse = { status: 400, body: { error: "You cannot request your own post." } };
        return;
      }
      if (post.status !== "open") {
        errorResponse = {
          status: 400,
          body: { error: "This Knowledge Date post is no longer accepting requests." },
        };
        return;
      }

      const { rows: approvedCountRows } = await client.query<{ cnt: number }>(
        "SELECT COUNT(*)::int AS cnt FROM huddle_requests WHERE post_id = $1 AND status = 'approved'",
        [postId]
      );
      const maxMembers = Number(post.max_members || 6);
      if (Number(approvedCountRows[0]?.cnt || 0) + 1 >= maxMembers) {
        errorResponse = {
          status: 400,
          body: { error: `This Huddle is already full (${maxMembers}/${maxMembers} people).` },
        };
        return;
      }

      const { rows: existingRows } = await client.query(
        "SELECT * FROM huddle_requests WHERE post_id = $1 AND requester_id = $2",
        [postId, userId]
      );

      if (existingRows.length > 0) {
        errorResponse = {
          status: 409,
          body: {
            error: "You have already sent a Count Me In request for this post.",
            request: existingRows[0],
          },
        };
        return;
      }

      const { rows: pendingCountRows } = await client.query<{ cnt: number }>(
        "SELECT COUNT(*)::int AS cnt FROM huddle_requests WHERE post_id = $1 AND status = 'pending'",
        [postId]
      );
      if (Number(pendingCountRows[0]?.cnt || 0) >= MAX_PENDING_REQUESTS_PER_HUDDLE) {
        errorResponse = {
          status: 429,
          body: {
            error: "This Huddle has too many pending requests. Please propose your request later.",
          },
        };
        return;
      }

      const { rows: createdRows } = await client.query(
        `INSERT INTO huddle_requests (post_id, requester_id, note, status)
         VALUES ($1, $2, $3, 'pending')
         RETURNING *`,
        [postId, userId, note.trim()]
      );
      created = createdRows[0];

      await client.query(
        `INSERT INTO huddle_interests (post_id, user_id, preference)
         VALUES ($1, $2, 'interesting')
         ON CONFLICT (post_id, user_id)
         DO UPDATE SET preference = 'interesting', updated_at = NOW()`,
        [postId, userId]
      );
    });

    if (errorResponse !== null) {
      const errResp = errorResponse as { status: number; body: Record<string, unknown> };
      res.status(errResp.status).json(errResp.body);
      return;
    }

    if (!created) {
      res.status(500).json({ error: "Failed to send request." });
      return;
    }

    const createdRecord = created as Record<string, unknown>;
    void emitSocketEvent(
      "request:created",
      {
        post_id: postId,
        request_id: createdRecord.id,
        requester_name: req.user!.name,
      },
      `user:${postAuthorId}`
    );

    res.status(201).json({ request: createdRecord });
  } catch (err) {
    console.error("Create request error:", err);
    res.status(500).json({ error: "Failed to send request." });
  }
});

// Outgoing requests made by the current user
router.get("/requests/outgoing", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { rows } = await query(
      `SELECT hr.*,
              p.title AS post_title,
              p.description AS post_description,
              p.tags AS post_tags,
              p.format AS post_format,
              p.interaction_type AS post_interaction_type,
              p.location_or_link AS post_location_or_link,
              p.availability AS post_availability,
              p.status AS post_status,
              u.id AS host_id,
              u.name AS host_name,
              u.headline AS host_headline,
              u.avatar_color AS host_avatar_color,
              c.id AS conversation_id,
              (
                SELECT COUNT(*)::int FROM conversation_members cm WHERE cm.conversation_id = c.id
              ) AS group_member_count,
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
       LEFT JOIN conversations c ON c.post_id = hr.post_id
       WHERE hr.requester_id = $1
       ORDER BY hr.created_at DESC, hr.id DESC`,
      [userId]
    );

    const requests = rows.map((r) => ({
      id: Number(r.id),
      post_id: Number(r.post_id),
      note: String(r.note || ""),
      status: String(r.status),
      created_at: r.created_at,
      conversation_id: r.status === "approved" && r.conversation_id ? Number(r.conversation_id) : null,
      group_member_count: r.status === "approved" && r.group_member_count ? Number(r.group_member_count) : 0,
      date_status: r.date_status ? String(r.date_status) : null,
      date_scheduled_at: r.date_scheduled_at ? String(r.date_scheduled_at) : null,
      post: {
        id: Number(r.post_id),
        title: String(r.post_title),
        description: String(r.post_description),
        tags: safeJsonParse<string[]>(r.post_tags, []),
        format: String(r.post_format),
        interaction_type: String(r.post_interaction_type || "learn"),
        location_or_link: String(r.post_location_or_link || ""),
        availability: String(r.post_availability || ""),
        status: String(r.post_status),
      },
      host: {
        id: Number(r.host_id),
        name: String(r.host_name),
        headline: String(r.host_headline || ""),
        avatar_color: String(r.host_avatar_color),
      },
    }));

    res.json({ requests });
  } catch (err) {
    console.error("Outgoing requests error:", err);
    res.status(500).json({ error: "Failed to load outgoing requests." });
  }
});

// Host approves or passes on an incoming request (adds approved requester into the post's shared group)
router.patch("/requests/:id/respond", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const requestId = Number(req.params.id);
    if (!Number.isInteger(requestId)) {
      res.status(400).json({ error: "Invalid request ID." });
      return;
    }
    const { action } = (req.body || {}) as { action?: string };

    if (!action || !["approve", "pass"].includes(action)) {
      res.status(400).json({ error: "Action must be 'approve' or 'pass'." });
      return;
    }

    const { rows } = await query(
      `SELECT hr.*,
              p.author_id,
              p.title AS post_title,
              p.format AS post_format,
              p.location_or_link AS post_location_or_link,
              p.availability AS post_availability,
              u.name AS requester_name,
              h.name AS host_name
       FROM huddle_requests hr
       JOIN posts p ON p.id = hr.post_id
       JOIN users u ON u.id = hr.requester_id
       JOIN users h ON h.id = p.author_id
       WHERE hr.id = $1`,
      [requestId]
    );

    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: "Request not found." });
      return;
    }
    if (row.author_id !== userId) {
      res.status(403).json({ error: "Only the post author can respond to this request." });
      return;
    }

    const nextStatus = action === "approve" ? "approved" : "passed";
    let conversationId: number | null = null;
    let joinSystemMsg: Record<string, unknown> | null = null;
    let memberIds: number[] = [];
    let postAutoClosed = false;
    let limitError: string | null = null;

    await withTransaction(async (client) => {
      if (nextStatus === "approved" && row.status !== "approved") {
        const { rows: postLockRows } = await client.query<{ max_members: number }>(
          "SELECT max_members FROM posts WHERE id = $1 FOR UPDATE",
          [row.post_id]
        );
        const maxMembers = Number(postLockRows[0]?.max_members || 6);
        const { rows: approvedCountRows } = await client.query<{ cnt: number }>(
          "SELECT COUNT(*)::int AS cnt FROM huddle_requests WHERE post_id = $1 AND status = 'approved'",
          [row.post_id]
        );
        const currentPeople = Number(approvedCountRows[0]?.cnt || 0) + 1;
        if (currentPeople >= maxMembers) {
          await client.query("UPDATE posts SET status = 'closed' WHERE id = $1", [row.post_id]);
          limitError = `This Huddle has reached its maximum limit of ${maxMembers} people.`;
          return;
        }
      }

      await client.query(
        "UPDATE huddle_requests SET status = $1, updated_at = NOW() WHERE id = $2",
        [nextStatus, requestId]
      );

      if (nextStatus === "approved") {
        // Ensure a single group conversation exists for this post
        const convoRes = await client.query<{ id: number }>(
          `INSERT INTO conversations (post_id, host_id)
           VALUES ($1, $2)
           ON CONFLICT (post_id) DO UPDATE SET post_id = EXCLUDED.post_id
           RETURNING id`,
          [row.post_id, row.author_id]
        );
        conversationId = Number(convoRes.rows[0].id);

        // Ensure host is a member
        await client.query(
          `INSERT INTO conversation_members (conversation_id, user_id, role, joined_message_id, last_read_message_id)
           VALUES ($1, $2, 'host', 0, 0)
           ON CONFLICT (conversation_id, user_id) DO NOTHING`,
          [conversationId, row.author_id]
        );

        // If this group doesn't have a Knowledge Date yet and the host provided a preferred date/time, use it directly as the confirmed meeting time
        const existingDateRes = await client.query<{ id: number }>(
          "SELECT id FROM knowledge_dates WHERE conversation_id = $1 LIMIT 1",
          [conversationId]
        );
        const preferredRaw = String(row.post_availability || "").trim();
        if (existingDateRes.rows.length === 0 && preferredRaw) {
          const dateFormat = row.post_format === "in-person" ? "in-person" : "virtual";
          const place = String(row.post_location_or_link || "").trim();
          await client.query(
            `INSERT INTO knowledge_dates (conversation_id, post_id, proposer_id, scheduled_at, format, place_or_link, notes, status)
             VALUES ($1, $2, $3, $4, $5, $6, '', 'confirmed')`,
            [conversationId, row.post_id, row.author_id, preferredRaw, dateFormat, place]
          );
        }

        // Record current max message ID so newly approved members cannot access previous chat
        const maxMsgRes = await client.query<{ max_id: number }>(
          "SELECT COALESCE(MAX(id), 0)::int AS max_id FROM messages WHERE conversation_id = $1",
          [conversationId]
        );
        const cutoffMsgId = Number(maxMsgRes.rows[0]?.max_id || 0);

        // Add the approved requester to the same post group with cutoff at cutoffMsgId
        const memberInsert = await client.query<{ id: number }>(
          `INSERT INTO conversation_members (conversation_id, user_id, role, joined_message_id, last_read_message_id)
           VALUES ($1, $2, 'member', $3, $3)
           ON CONFLICT (conversation_id, user_id) DO NOTHING
           RETURNING id`,
          [conversationId, row.requester_id, cutoffMsgId]
        );

        if (memberInsert.rows.length > 0) {
          const joinMetadata = {
            event: "member_joined",
            joined_user_id: Number(row.requester_id),
            joined_user_name: String(row.requester_name),
          };
          const msgRes = await client.query(
            `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
             VALUES ($1, NULL, $2, 'system', $3::jsonb)
             RETURNING *`,
            [
              conversationId,
              `${row.requester_name} has joined this Huddle.`,
              JSON.stringify(joinMetadata),
            ]
          );
          joinSystemMsg = {
            ...msgRes.rows[0],
            sender: null,
            metadata: joinMetadata,
          };
        }

        const memRes = await client.query<{ user_id: number }>(
          "SELECT user_id FROM conversation_members WHERE conversation_id = $1",
          [conversationId]
        );
        memberIds = memRes.rows.map((m) => Number(m.user_id));

        const { rows: postCapRows } = await client.query<{ max_members: number }>(
          "SELECT max_members FROM posts WHERE id = $1",
          [row.post_id]
        );
        const maxMembers = Number(postCapRows[0]?.max_members || 6);
        if (memberIds.length >= maxMembers) {
          await client.query("UPDATE posts SET status = 'closed' WHERE id = $1", [row.post_id]);
          postAutoClosed = true;
        }
      }
    });

    if (limitError) {
      res.status(400).json({ error: limitError });
      return;
    }

    const payload = {
      request_id: requestId,
      post_id: Number(row.post_id),
      status: nextStatus,
      conversation_id: conversationId,
    };
    const events: SocketEmitItem[] = [
      {
        rooms: [`user:${row.requester_id}`, `user:${row.author_id}`],
        event: "request:updated",
        payload,
      },
    ];
    if (postAutoClosed) {
      events.push({
        event: "post:updated",
        payload: { post_id: Number(row.post_id), status: "closed" },
      });
    }
    if (conversationId) {
      if (joinSystemMsg) {
        events.push({
          rooms: [`conversation:${conversationId}`],
          event: "message:new",
          payload: joinSystemMsg,
        });
      }
      if (memberIds.length > 0) {
        events.push({
          rooms: memberIds.map((mid) => `user:${mid}`),
          event: "conversation:created",
          payload: { conversation_id: conversationId },
        });
      }
    }
    void emitSocketEvents(events);

    res.json({
      id: requestId,
      status: nextStatus,
      conversation_id: conversationId,
    });
  } catch (err) {
    console.error("Respond to request error:", err);
    res.status(500).json({ error: "Failed to respond to request." });
  }
});

export default router;
