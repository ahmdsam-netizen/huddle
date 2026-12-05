import express, { type Request, type Response } from "express";
import type { QueryResultRow } from "pg";
import type { Server } from "socket.io";
import { query, safeJsonParse, withTransaction } from "../db.js";
import { requireAuth } from "../middleware/auth.js";
import type { DateProposalMetadata, GroupMember, Message, MessageType } from "../types.js";

const router = express.Router();

interface AuthorizedConvo {
  id: number;
  post_id: number;
  host_id: number;
  post_title: string;
  post_description: string;
  post_format: string;
  post_tags: unknown;
  post_location_or_link: string;
  post_availability: string;
  my_role: "host" | "member";
  joined_message_id: number;
  members: GroupMember[];
}

async function getAuthorizedConversation(
  conversationId: number,
  userId: number
): Promise<AuthorizedConvo | "forbidden" | null> {
  const { rows } = await query(
    `SELECT c.*,
            p.title AS post_title,
            p.description AS post_description,
            p.format AS post_format,
            p.tags AS post_tags,
            p.location_or_link AS post_location_or_link,
            p.availability AS post_availability
     FROM conversations c
     JOIN posts p ON p.id = c.post_id
     WHERE c.id = $1`,
    [conversationId]
  );

  const convo = rows[0];
  if (!convo) return null;

  const { rows: memberRows } = await query(
    `SELECT u.id, u.name, u.headline, u.avatar_color, cm.role, cm.joined_message_id
     FROM conversation_members cm
     JOIN users u ON u.id = cm.user_id
     WHERE cm.conversation_id = $1
     ORDER BY CASE cm.role WHEN 'host' THEN 0 ELSE 1 END, cm.joined_at ASC`,
    [conversationId]
  );

  const members: GroupMember[] = memberRows.map((m) => ({
    id: Number(m.id),
    name: String(m.name),
    headline: String(m.headline || ""),
    avatar_color: String(m.avatar_color),
    role: m.role as "host" | "member",
  }));

  const meRow = memberRows.find((m) => Number(m.id) === userId);
  if (!meRow) return "forbidden";

  return {
    id: Number(convo.id),
    post_id: Number(convo.post_id),
    host_id: Number(convo.host_id),
    post_title: String(convo.post_title),
    post_description: String(convo.post_description),
    post_format: String(convo.post_format),
    post_tags: convo.post_tags,
    post_location_or_link: String(convo.post_location_or_link || ""),
    post_availability: String(convo.post_availability || ""),
    my_role: meRow.role as "host" | "member",
    joined_message_id: Number(meRow.joined_message_id || 0),
    members,
  };
}

function personalizeJoinText(
  content: string,
  metadata: DateProposalMetadata,
  viewerId: number
): string {
  if (metadata.event === "member_joined" && metadata.joined_user_id) {
    if (Number(metadata.joined_user_id) === viewerId) {
      return "You have joined this Huddle.";
    }
    if (metadata.joined_user_name) {
      return `${metadata.joined_user_name} has joined this Huddle.`;
    }
  }
  return content;
}

function formatMessageRow(row: QueryResultRow, viewerId?: number): Message {
  const metadata = safeJsonParse<DateProposalMetadata>(row.metadata, {});
  const rawContent = String(row.content);
  const content =
    viewerId && row.type === "system"
      ? personalizeJoinText(rawContent, metadata, viewerId)
      : rawContent;

  return {
    id: Number(row.id),
    conversation_id: Number(row.conversation_id),
    sender_id: row.sender_id ? Number(row.sender_id) : null,
    sender: row.sender_id && row.sender_name
      ? {
          id: Number(row.sender_id),
          name: String(row.sender_name),
          avatar_color: String(row.sender_avatar_color || "#C85A3A"),
        }
      : null,
    content,
    type: row.type as MessageType,
    metadata,
    created_at: row.created_at as Date | string,
  };
}

async function getVotesByDateIds(dateIds: number[], userId: number) {
  const map = new Map<
    number,
    {
      up_count: number;
      down_count: number;
      my_vote: "up" | "down" | null;
      voters: Array<{ id: number; name: string; vote: "up" | "down" }>;
    }
  >();
  for (const id of dateIds) {
    map.set(id, { up_count: 0, down_count: 0, my_vote: null, voters: [] });
  }
  if (dateIds.length === 0) return map;

  const { rows } = await query(
    `SELECT kdv.date_id, kdv.user_id, kdv.vote, u.name
     FROM knowledge_date_votes kdv
     JOIN users u ON u.id = kdv.user_id
     WHERE kdv.date_id = ANY($1::int[])
     ORDER BY kdv.created_at ASC`,
    [dateIds]
  );

  for (const r of rows) {
    const entry = map.get(Number(r.date_id));
    if (!entry) continue;
    const vote = r.vote as "up" | "down";
    if (vote === "up") entry.up_count += 1;
    else entry.down_count += 1;
    if (Number(r.user_id) === userId) entry.my_vote = vote;
    entry.voters.push({ id: Number(r.user_id), name: String(r.name), vote });
  }

  return map;
}

// List all group conversations for the current user
router.get("/", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const { rows } = await query(
      `SELECT c.*,
              cm.role AS my_role,
              p.title AS post_title,
              p.format AS post_format,
              p.tags AS post_tags,
              p.availability AS post_availability,
              (
                SELECT COALESCE(json_agg(json_build_object(
                  'id', u.id,
                  'name', u.name,
                  'headline', u.headline,
                  'avatar_color', u.avatar_color,
                  'role', cm2.role
                ) ORDER BY CASE cm2.role WHEN 'host' THEN 0 ELSE 1 END, cm2.joined_at ASC), '[]'::json)
                FROM conversation_members cm2
                JOIN users u ON u.id = cm2.user_id
                WHERE cm2.conversation_id = c.id
              ) AS members,
              (SELECT m.content FROM messages m WHERE m.conversation_id = c.id AND m.id > cm.joined_message_id ORDER BY m.id DESC LIMIT 1) AS last_message,
              (SELECT m.metadata FROM messages m WHERE m.conversation_id = c.id AND m.id > cm.joined_message_id ORDER BY m.id DESC LIMIT 1) AS last_message_metadata,
              (SELECT u2.name FROM messages m LEFT JOIN users u2 ON u2.id = m.sender_id WHERE m.conversation_id = c.id AND m.id > cm.joined_message_id ORDER BY m.id DESC LIMIT 1) AS last_message_sender_name,
              (SELECT m.type FROM messages m WHERE m.conversation_id = c.id AND m.id > cm.joined_message_id ORDER BY m.id DESC LIMIT 1) AS last_message_type,
              (SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id AND m.id > cm.joined_message_id ORDER BY m.id DESC LIMIT 1) AS last_message_at,
              (
                SELECT COUNT(*)::int
                FROM messages m
                WHERE m.conversation_id = c.id
                  AND m.id > GREATEST(cm.last_read_message_id, cm.joined_message_id)
                  AND (m.sender_id IS NULL OR m.sender_id <> $1)
              ) AS unseen_count,
              (SELECT kd.id FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_id,
              (SELECT kd.status FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_status,
              (SELECT kd.scheduled_at FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_scheduled_at,
              (SELECT kd.format FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_format,
              (SELECT kd.place_or_link FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_place_or_link
       FROM conversations c
       JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = $1
       JOIN posts p ON p.id = c.post_id
       ORDER BY COALESCE((SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id AND m.id > cm.joined_message_id ORDER BY m.id DESC LIMIT 1), c.created_at) DESC, c.id DESC`,
      [userId]
    );

    const conversations = rows.map((r) => {
      const members = safeJsonParse<GroupMember[]>(r.members, []);
      const lastMeta = safeJsonParse<DateProposalMetadata>(r.last_message_metadata, {});
      const lastMsgType = String(r.last_message_type || "system");
      const rawLast = r.last_message ? String(r.last_message) : "";
      const lastMessage =
        lastMsgType === "system" ? personalizeJoinText(rawLast, lastMeta, userId) : rawLast;
      const unseenCount = Number(r.unseen_count || 0);

      return {
        id: Number(r.id),
        post_id: Number(r.post_id),
        role: r.my_role as "host" | "member",
        created_at: r.created_at,
        post: {
          id: Number(r.post_id),
          title: String(r.post_title),
          format: String(r.post_format),
          tags: safeJsonParse<string[]>(r.post_tags, []),
          availability: String(r.post_availability || ""),
        },
        members,
        member_count: members.length,
        last_message: lastMessage,
        last_message_sender_name: r.last_message_sender_name
          ? String(r.last_message_sender_name)
          : null,
        last_message_type: lastMsgType,
        last_message_at: r.last_message_at || r.created_at,
        unseen_count: unseenCount,
        has_unseen: unseenCount > 0,
        active_date: r.date_id
          ? {
              id: Number(r.date_id),
              status: String(r.date_status),
              scheduled_at: String(r.date_scheduled_at),
              format: String(r.date_format),
              place_or_link: String(r.date_place_or_link || ""),
            }
          : null,
      };
    });

    res.json({ conversations });
  } catch (err) {
    console.error("List conversations error:", err);
    res.status(500).json({ error: "Failed to load conversations." });
  }
});

// Fetch message thread + knowledge dates for a group conversation (enforces joined_message_id cutoff & marks read)
router.get("/:id/messages", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const convoId = Number(req.params.id);
    if (!Number.isInteger(convoId)) {
      res.status(400).json({ error: "Invalid conversation ID." });
      return;
    }

    const convo = await getAuthorizedConversation(convoId, userId);
    if (!convo) {
      res.status(404).json({ error: "Conversation not found." });
      return;
    }
    if (convo === "forbidden") {
      res.status(403).json({ error: "Access denied." });
      return;
    }

    const { rows: messageRows } = await query(
      `SELECT m.*, u.name AS sender_name, u.avatar_color AS sender_avatar_color
       FROM messages m
       LEFT JOIN users u ON u.id = m.sender_id
       WHERE m.conversation_id = $1 AND m.id > $2
       ORDER BY m.id ASC`,
      [convoId, convo.joined_message_id]
    );

    const { rows: dateRows } = await query(
      `SELECT kd.*, u.name AS proposer_name
       FROM knowledge_dates kd
       JOIN users u ON u.id = kd.proposer_id
       WHERE kd.conversation_id = $1
       ORDER BY kd.id DESC`,
      [convoId]
    );

    const votesMap = await getVotesByDateIds(
      dateRows.map((d) => Number(d.id)),
      userId
    );

    const knowledgeDates = dateRows.map((d) => ({
      ...d,
      votes: votesMap.get(Number(d.id)) || {
        up_count: 0,
        down_count: 0,
        my_vote: null,
        voters: [],
      },
    }));

    // Mark conversation read up to latest message
    await query(
      `UPDATE conversation_members
       SET last_read_message_id = GREATEST(
         last_read_message_id,
         COALESCE((SELECT MAX(id) FROM messages WHERE conversation_id = $1), 0)
       )
       WHERE conversation_id = $1 AND user_id = $2`,
      [convoId, userId]
    );

    res.json({
      conversation: {
        id: convo.id,
        post_id: convo.post_id,
        role: convo.my_role,
        post: {
          id: convo.post_id,
          title: convo.post_title,
          description: convo.post_description,
          format: convo.post_format,
          tags: safeJsonParse<string[]>(convo.post_tags, []),
          location_or_link: convo.post_location_or_link,
          availability: convo.post_availability,
        },
        members: convo.members,
      },
      messages: messageRows.map((row) => formatMessageRow(row, userId)),
      knowledge_dates: knowledgeDates,
    });
  } catch (err) {
    console.error("Fetch messages error:", err);
    res.status(500).json({ error: "Failed to load messages." });
  }
});

// Explicitly mark a group conversation as read
router.post("/:id/read", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const convoId = Number(req.params.id);
    if (!Number.isInteger(convoId)) {
      res.status(400).json({ error: "Invalid conversation ID." });
      return;
    }
    await query(
      `UPDATE conversation_members
       SET last_read_message_id = GREATEST(
         last_read_message_id,
         COALESCE((SELECT MAX(id) FROM messages WHERE conversation_id = $1), 0)
       )
       WHERE conversation_id = $1 AND user_id = $2`,
      [convoId, userId]
    );
    res.json({ ok: true });
  } catch (err) {
    console.error("Mark read error:", err);
    res.status(500).json({ error: "Failed to mark conversation as read." });
  }
});

// Send a text message to the group
router.post("/:id/messages", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const convoId = Number(req.params.id);
    if (!Number.isInteger(convoId)) {
      res.status(400).json({ error: "Invalid conversation ID." });
      return;
    }
    const { content } = (req.body || {}) as { content?: string };

    const convo = await getAuthorizedConversation(convoId, userId);
    if (!convo) {
      res.status(404).json({ error: "Conversation not found." });
      return;
    }
    if (convo === "forbidden") {
      res.status(403).json({ error: "Access denied." });
      return;
    }

    if (!content || !content.trim()) {
      res.status(400).json({ error: "Message content cannot be empty." });
      return;
    }

    const { rows } = await query(
      `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
       VALUES ($1, $2, $3, 'text', '{}'::jsonb)
       RETURNING *`,
      [convoId, userId, content.trim()]
    );

    const message = formatMessageRow(
      {
        ...rows[0],
        sender_name: req.user!.name,
        sender_avatar_color: req.user!.avatar_color,
      },
      userId
    );

    await query(
      `UPDATE conversation_members
       SET last_read_message_id = GREATEST(last_read_message_id, $1)
       WHERE conversation_id = $2 AND user_id = $3`,
      [message.id, convoId, userId]
    );

    const io = req.app.get("io") as Server | undefined;
    if (io) {
      io.to(`conversation:${convoId}`).emit("message:new", message);
      for (const m of convo.members) {
        if (m.id !== userId) {
          io.to(`user:${m.id}`).emit("notification:message", {
            conversation_id: convoId,
            message,
            sender_name: req.user!.name,
          });
        }
      }
    }

    res.status(201).json({ message });
  } catch (err) {
    console.error("Send message error:", err);
    res.status(500).json({ error: "Failed to send message." });
  }
});

// Host schedules or updates a Knowledge Date for members to vote on
router.post("/:id/date-proposal", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const convoId = Number(req.params.id);
    if (!Number.isInteger(convoId)) {
      res.status(400).json({ error: "Invalid conversation ID." });
      return;
    }
    const { scheduled_at, format = "virtual", place_or_link = "", notes = "" } =
      (req.body || {}) as {
        scheduled_at?: string;
        format?: string;
        place_or_link?: string;
        notes?: string;
      };

    const convo = await getAuthorizedConversation(convoId, userId);
    if (!convo) {
      res.status(404).json({ error: "Conversation not found." });
      return;
    }
    if (convo === "forbidden") {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    if (convo.my_role !== "host") {
      res.status(403).json({ error: "Only the Huddle host can schedule the Knowledge Date." });
      return;
    }

    if (!scheduled_at || !String(scheduled_at).trim()) {
      res.status(400).json({ error: "Please choose a date and time." });
      return;
    }

    const validFormat = format === "in-person" ? "in-person" : "virtual";

    let createdDate!: QueryResultRow;
    let createdMessage!: Message;

    await withTransaction(async (client) => {
      await client.query(
        "UPDATE knowledge_dates SET status = 'declined', updated_at = NOW() WHERE conversation_id = $1 AND status = 'proposed'",
        [convoId]
      );

      const { rows: priorMsgs } = await client.query(
        "SELECT id, metadata FROM messages WHERE conversation_id = $1 AND type = 'date_proposal'",
        [convoId]
      );
      for (const pm of priorMsgs) {
        const meta = safeJsonParse<DateProposalMetadata>(pm.metadata, {});
        if (meta.status === "proposed") {
          meta.status = "declined";
          await client.query("UPDATE messages SET metadata = $1::jsonb WHERE id = $2", [
            JSON.stringify(meta),
            pm.id,
          ]);
        }
      }

      const { rows: dateRows } = await client.query(
        `INSERT INTO knowledge_dates (conversation_id, post_id, proposer_id, scheduled_at, format, place_or_link, notes, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'proposed')
         RETURNING *`,
        [
          convoId,
          convo.post_id,
          userId,
          String(scheduled_at).trim(),
          validFormat,
          place_or_link.trim(),
          notes.trim(),
        ]
      );

      createdDate = dateRows[0];

      const metadata: DateProposalMetadata = {
        date_id: Number(createdDate.id),
        scheduled_at: String(createdDate.scheduled_at),
        format: createdDate.format as "in-person" | "virtual",
        place_or_link: String(createdDate.place_or_link),
        notes: String(createdDate.notes),
        status: "proposed",
        proposer_name: req.user!.name,
      };

      const { rows: msgRows } = await client.query(
        `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
         VALUES ($1, $2, 'Proposed a Knowledge Date', 'date_proposal', $3::jsonb)
         RETURNING *`,
        [convoId, userId, JSON.stringify(metadata)]
      );

      createdMessage = formatMessageRow(
        {
          ...msgRows[0],
          sender_name: req.user!.name,
          sender_avatar_color: req.user!.avatar_color,
        },
        userId
      );

      await client.query(
        `UPDATE conversation_members
         SET last_read_message_id = GREATEST(last_read_message_id, $1)
         WHERE conversation_id = $2 AND user_id = $3`,
        [createdMessage.id, convoId, userId]
      );
    });

    const io = req.app.get("io") as Server | undefined;
    if (io) {
      io.to(`conversation:${convoId}`).emit("message:new", createdMessage);
      io.to(`conversation:${convoId}`).emit("date:updated", {
        conversation_id: convoId,
        knowledge_date: createdDate,
      });
      for (const m of convo.members) {
        if (m.id !== userId) {
          io.to(`user:${m.id}`).emit("notification:message", {
            conversation_id: convoId,
            message: createdMessage,
            sender_name: req.user!.name,
          });
        }
      }
    }

    res.status(201).json({ knowledge_date: createdDate, message: createdMessage });
  } catch (err) {
    console.error("Propose date error:", err);
    res.status(500).json({ error: "Failed to propose Knowledge Date." });
  }
});

// Group members vote on the host's proposed Knowledge Date
router.post("/:id/date-proposal/:dateId/vote", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const convoId = Number(req.params.id);
    const dateId = Number(req.params.dateId);
    if (!Number.isInteger(convoId) || !Number.isInteger(dateId)) {
      res.status(400).json({ error: "Invalid ID." });
      return;
    }
    const { vote } = (req.body || {}) as { vote?: string };
    if (vote !== "up" && vote !== "down") {
      res.status(400).json({ error: "Vote must be 'up' or 'down'." });
      return;
    }

    const convo = await getAuthorizedConversation(convoId, userId);
    if (!convo) {
      res.status(404).json({ error: "Conversation not found." });
      return;
    }
    if (convo === "forbidden") {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    if (convo.my_role === "host") {
      res.status(400).json({ error: "As host, you confirm the Knowledge Date after members vote." });
      return;
    }

    const { rows: kdRows } = await query(
      "SELECT * FROM knowledge_dates WHERE id = $1 AND conversation_id = $2",
      [dateId, convoId]
    );
    const kd = kdRows[0];
    if (!kd) {
      res.status(404).json({ error: "Knowledge Date not found." });
      return;
    }
    if (kd.status !== "proposed") {
      res.status(400).json({ error: "Voting is closed for this Knowledge Date." });
      return;
    }

    const { rows: existingVote } = await query<{ vote: string }>(
      "SELECT vote FROM knowledge_date_votes WHERE date_id = $1 AND user_id = $2",
      [dateId, userId]
    );

    if (existingVote[0] && existingVote[0].vote === vote) {
      await query("DELETE FROM knowledge_date_votes WHERE date_id = $1 AND user_id = $2", [
        dateId,
        userId,
      ]);
    } else {
      await query(
        `INSERT INTO knowledge_date_votes (date_id, user_id, vote)
         VALUES ($1, $2, $3)
         ON CONFLICT (date_id, user_id) DO UPDATE SET vote = EXCLUDED.vote`,
        [dateId, userId, vote]
      );
    }

    const votesMap = await getVotesByDateIds([dateId], userId);
    const votes = votesMap.get(dateId);

    const io = req.app.get("io") as Server | undefined;
    if (io) {
      io.to(`conversation:${convoId}`).emit("date:updated", {
        conversation_id: convoId,
        knowledge_date: kd,
      });
    }

    res.json({ votes });
  } catch (err) {
    console.error("Vote date error:", err);
    res.status(500).json({ error: "Failed to save vote." });
  }
});

// Only host can confirm or cancel a Knowledge Date
router.patch("/:id/date-proposal/:dateId", requireAuth, async (req: Request, res: Response) => {
  try {
    const userId = req.user!.id;
    const convoId = Number(req.params.id);
    const dateId = Number(req.params.dateId);
    if (!Number.isInteger(convoId) || !Number.isInteger(dateId)) {
      res.status(400).json({ error: "Invalid ID." });
      return;
    }
    const { action } = (req.body || {}) as { action?: string };

    if (!action || !["confirm", "decline", "cancel"].includes(action)) {
      res.status(400).json({ error: "Action must be 'confirm', 'decline', or 'cancel'." });
      return;
    }

    const convo = await getAuthorizedConversation(convoId, userId);
    if (!convo) {
      res.status(404).json({ error: "Conversation not found." });
      return;
    }
    if (convo === "forbidden") {
      res.status(403).json({ error: "Access denied." });
      return;
    }
    if (convo.my_role !== "host") {
      res.status(403).json({ error: "Only the Huddle host can confirm or cancel the Knowledge Date." });
      return;
    }

    const { rows: kdRows } = await query(
      "SELECT * FROM knowledge_dates WHERE id = $1 AND conversation_id = $2",
      [dateId, convoId]
    );
    const kd = kdRows[0];
    if (!kd) {
      res.status(404).json({ error: "Knowledge Date proposal not found." });
      return;
    }

    const statusMap: Record<string, string> = {
      confirm: "confirmed",
      decline: "declined",
      cancel: "cancelled",
    };
    const nextStatus = statusMap[action];

    let updatedDate!: QueryResultRow;
    let sysMessage!: Message;

    await withTransaction(async (client) => {
      const { rows: updRows } = await client.query(
        "UPDATE knowledge_dates SET status = $1, updated_at = NOW() WHERE id = $2 RETURNING *",
        [nextStatus, dateId]
      );
      updatedDate = updRows[0];

      const { rows: proposalMsgs } = await client.query(
        "SELECT id, metadata FROM messages WHERE conversation_id = $1 AND type = 'date_proposal'",
        [convoId]
      );
      for (const pm of proposalMsgs) {
        const meta = safeJsonParse<DateProposalMetadata>(pm.metadata, {});
        if (Number(meta.date_id) === dateId) {
          meta.status = nextStatus as DateProposalMetadata["status"];
          await client.query("UPDATE messages SET metadata = $1::jsonb WHERE id = $2", [
            JSON.stringify(meta),
            pm.id,
          ]);
        }
      }

      const sysText =
        nextStatus === "confirmed"
          ? `${req.user!.name} confirmed the Knowledge Date for the group.`
          : nextStatus === "declined"
            ? `${req.user!.name} closed this timing proposal.`
            : `${req.user!.name} cancelled the scheduled Knowledge Date.`;

      const { rows: sysRows } = await client.query(
        `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
         VALUES ($1, NULL, $2, 'system', '{}'::jsonb)
         RETURNING *`,
        [convoId, sysText]
      );

      sysMessage = formatMessageRow(sysRows[0], userId);

      await client.query(
        `UPDATE conversation_members
         SET last_read_message_id = GREATEST(last_read_message_id, $1)
         WHERE conversation_id = $2 AND user_id = $3`,
        [sysMessage.id, convoId, userId]
      );
    });

    const io = req.app.get("io") as Server | undefined;
    if (io) {
      io.to(`conversation:${convoId}`).emit("message:new", sysMessage);
      io.to(`conversation:${convoId}`).emit("date:updated", {
        conversation_id: convoId,
        knowledge_date: updatedDate,
      });
      for (const m of convo.members) {
        if (m.id !== userId) {
          io.to(`user:${m.id}`).emit("date:updated", {
            conversation_id: convoId,
            knowledge_date: updatedDate,
          });
        }
      }
    }

    res.json({ knowledge_date: updatedDate, message: sysMessage });
  } catch (err) {
    console.error("Respond date error:", err);
    res.status(500).json({ error: "Failed to update Knowledge Date." });
  }
});

export default router;
