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
    `SELECT u.id, u.name, u.headline, u.avatar_color, cm.role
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

  const me = members.find((m) => m.id === userId);
  if (!me) return "forbidden";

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
    my_role: me.role,
    members,
  };
}

function formatMessageRow(row: QueryResultRow): Message {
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
    content: String(row.content),
    type: row.type as MessageType,
    metadata: safeJsonParse<DateProposalMetadata>(row.metadata, {}),
    created_at: row.created_at as Date | string,
  };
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
              (SELECT m.content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message,
              (SELECT u2.name FROM messages m LEFT JOIN users u2 ON u2.id = m.sender_id WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message_sender_name,
              (SELECT m.type FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message_type,
              (SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message_at,
              (SELECT kd.id FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_id,
              (SELECT kd.status FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_status,
              (SELECT kd.scheduled_at FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_scheduled_at,
              (SELECT kd.format FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_format,
              (SELECT kd.place_or_link FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_place_or_link
       FROM conversations c
       JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = $1
       JOIN posts p ON p.id = c.post_id
       ORDER BY COALESCE((SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1), c.created_at) DESC, c.id DESC`,
      [userId]
    );

    const conversations = rows.map((r) => {
      const members = safeJsonParse<GroupMember[]>(r.members, []);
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
        },
        members,
        member_count: members.length,
        last_message: r.last_message ? String(r.last_message) : "",
        last_message_sender_name: r.last_message_sender_name
          ? String(r.last_message_sender_name)
          : null,
        last_message_type: String(r.last_message_type || "system"),
        last_message_at: r.last_message_at || r.created_at,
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

// Fetch message thread + knowledge dates for a group conversation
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
       WHERE m.conversation_id = $1
       ORDER BY m.id ASC`,
      [convoId]
    );

    const { rows: dateRows } = await query(
      `SELECT kd.*, u.name AS proposer_name
       FROM knowledge_dates kd
       JOIN users u ON u.id = kd.proposer_id
       WHERE kd.conversation_id = $1
       ORDER BY kd.id DESC`,
      [convoId]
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
      messages: messageRows.map(formatMessageRow),
      knowledge_dates: dateRows,
    });
  } catch (err) {
    console.error("Fetch messages error:", err);
    res.status(500).json({ error: "Failed to load messages." });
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

    const message = formatMessageRow({
      ...rows[0],
      sender_name: req.user!.name,
      sender_avatar_color: req.user!.avatar_color,
    });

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

// Propose a Knowledge Date for the group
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

      createdMessage = formatMessageRow({
        ...msgRows[0],
        sender_name: req.user!.name,
        sender_avatar_color: req.user!.avatar_color,
      });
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

// Confirm, decline, or cancel a proposed Knowledge Date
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

    const { rows: kdRows } = await query(
      "SELECT * FROM knowledge_dates WHERE id = $1 AND conversation_id = $2",
      [dateId, convoId]
    );
    const kd = kdRows[0];
    if (!kd) {
      res.status(404).json({ error: "Knowledge Date proposal not found." });
      return;
    }

    if ((action === "confirm" || action === "decline") && Number(kd.proposer_id) === userId) {
      res.status(400).json({ error: "Another group member needs to respond to your proposal." });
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
          ? `${req.user!.name} confirmed the Knowledge Date for the group! It's on the calendar.`
          : nextStatus === "declined"
            ? `${req.user!.name} suggested finding another time for the Knowledge Date.`
            : `${req.user!.name} cancelled the scheduled Knowledge Date.`;

      const { rows: sysRows } = await client.query(
        `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
         VALUES ($1, NULL, $2, 'system', '{}'::jsonb)
         RETURNING *`,
        [convoId, sysText]
      );

      sysMessage = formatMessageRow(sysRows[0]);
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
