import express from "express";
import db, { safeJsonParse } from "../db.js";
import { requireAuth } from "../middleware/auth.js";

const router = express.Router();

function getAuthorizedConversation(conversationId, userId) {
  const convo = db
    .prepare(
      `SELECT c.*,
              p.title AS post_title,
              p.description AS post_description,
              p.format AS post_format,
              p.tags AS post_tags,
              p.location_or_link AS post_location_or_link,
              p.availability AS post_availability,
              host.name AS host_name,
              host.headline AS host_headline,
              host.avatar_color AS host_avatar_color,
              guest.name AS guest_name,
              guest.headline AS guest_headline,
              guest.avatar_color AS guest_avatar_color
       FROM conversations c
       JOIN posts p ON p.id = c.post_id
       JOIN users host ON host.id = c.host_id
       JOIN users guest ON guest.id = c.guest_id
       WHERE c.id = ?`
    )
    .get(conversationId);

  if (!convo) return null;
  if (convo.host_id !== userId && convo.guest_id !== userId) return "forbidden";
  return convo;
}

function formatMessageRow(row) {
  return {
    id: row.id,
    conversation_id: row.conversation_id,
    sender_id: row.sender_id,
    content: row.content,
    type: row.type,
    metadata: safeJsonParse(row.metadata, {}),
    created_at: row.created_at,
  };
}

// List all unlocked conversations for the current user
router.get("/", requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT c.*,
              p.title AS post_title,
              p.format AS post_format,
              p.tags AS post_tags,
              host.name AS host_name,
              host.headline AS host_headline,
              host.avatar_color AS host_avatar_color,
              guest.name AS guest_name,
              guest.headline AS guest_headline,
              guest.avatar_color AS guest_avatar_color,
              (SELECT m.content FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message,
              (SELECT m.type FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message_type,
              (SELECT m.created_at FROM messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) AS last_message_at,
              (SELECT kd.id FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_id,
              (SELECT kd.status FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_status,
              (SELECT kd.scheduled_at FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_scheduled_at,
              (SELECT kd.format FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_format,
              (SELECT kd.place_or_link FROM knowledge_dates kd WHERE kd.conversation_id = c.id ORDER BY kd.id DESC LIMIT 1) AS date_place_or_link
       FROM conversations c
       JOIN posts p ON p.id = c.post_id
       JOIN users host ON host.id = c.host_id
       JOIN users guest ON guest.id = c.guest_id
       WHERE c.host_id = ? OR c.guest_id = ?
       ORDER BY COALESCE(last_message_at, c.created_at) DESC, c.id DESC`
    )
    .all(req.user.id, req.user.id);

  const conversations = rows.map((r) => {
    const isHost = r.host_id === req.user.id;
    return {
      id: r.id,
      post_id: r.post_id,
      request_id: r.request_id,
      role: isHost ? "host" : "guest",
      created_at: r.created_at,
      post: {
        id: r.post_id,
        title: r.post_title,
        format: r.post_format,
        tags: safeJsonParse(r.post_tags, []),
      },
      partner: isHost
        ? {
            id: r.guest_id,
            name: r.guest_name,
            headline: r.guest_headline,
            avatar_color: r.guest_avatar_color,
          }
        : {
            id: r.host_id,
            name: r.host_name,
            headline: r.host_headline,
            avatar_color: r.host_avatar_color,
          },
      last_message: r.last_message || "",
      last_message_type: r.last_message_type || "system",
      last_message_at: r.last_message_at || r.created_at,
      active_date: r.date_id
        ? {
            id: r.date_id,
            status: r.date_status,
            scheduled_at: r.date_scheduled_at,
            format: r.date_format,
            place_or_link: r.date_place_or_link,
          }
        : null,
    };
  });

  res.json({ conversations });
});

// Fetch message thread + knowledge dates for a conversation
router.get("/:id/messages", requireAuth, (req, res) => {
  const convoId = Number(req.params.id);
  const convo = getAuthorizedConversation(convoId, req.user.id);
  if (!convo) return res.status(404).json({ error: "Conversation not found." });
  if (convo === "forbidden") return res.status(403).json({ error: "Access denied." });

  const messageRows = db
    .prepare("SELECT * FROM messages WHERE conversation_id = ? ORDER BY id ASC")
    .all(convoId);

  const dateRows = db
    .prepare("SELECT * FROM knowledge_dates WHERE conversation_id = ? ORDER BY id DESC")
    .all(convoId);

  const isHost = convo.host_id === req.user.id;

  res.json({
    conversation: {
      id: convo.id,
      post_id: convo.post_id,
      role: isHost ? "host" : "guest",
      post: {
        id: convo.post_id,
        title: convo.post_title,
        description: convo.post_description,
        format: convo.post_format,
        tags: safeJsonParse(convo.post_tags, []),
        location_or_link: convo.post_location_or_link,
        availability: convo.post_availability,
      },
      partner: isHost
        ? {
            id: convo.guest_id,
            name: convo.guest_name,
            headline: convo.guest_headline,
            avatar_color: convo.guest_avatar_color,
          }
        : {
            id: convo.host_id,
            name: convo.host_name,
            headline: convo.host_headline,
            avatar_color: convo.host_avatar_color,
          },
    },
    messages: messageRows.map(formatMessageRow),
    knowledge_dates: dateRows,
  });
});

// Send a text message
router.post("/:id/messages", requireAuth, (req, res) => {
  const convoId = Number(req.params.id);
  const { content } = req.body || {};

  const convo = getAuthorizedConversation(convoId, req.user.id);
  if (!convo) return res.status(404).json({ error: "Conversation not found." });
  if (convo === "forbidden") return res.status(403).json({ error: "Access denied." });

  if (!content || !content.trim()) {
    return res.status(400).json({ error: "Message content cannot be empty." });
  }

  const result = db
    .prepare(
      `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
       VALUES (?, ?, ?, 'text', '{}')`
    )
    .run(convoId, req.user.id, content.trim());

  const message = formatMessageRow(
    db.prepare("SELECT * FROM messages WHERE id = ?").get(result.lastInsertRowid)
  );

  const partnerId = convo.host_id === req.user.id ? convo.guest_id : convo.host_id;
  const io = req.app.get("io");
  if (io) {
    io.to(`conversation:${convoId}`).emit("message:new", message);
    io.to(`user:${partnerId}`).emit("notification:message", {
      conversation_id: convoId,
      message,
      sender_name: req.user.name,
    });
  }

  res.status(201).json({ message });
});

// Propose a Knowledge Date inside a conversation
router.post("/:id/date-proposal", requireAuth, (req, res) => {
  const convoId = Number(req.params.id);
  const { scheduled_at, format = "virtual", place_or_link = "", notes = "" } = req.body || {};

  const convo = getAuthorizedConversation(convoId, req.user.id);
  if (!convo) return res.status(404).json({ error: "Conversation not found." });
  if (convo === "forbidden") return res.status(403).json({ error: "Access denied." });

  if (!scheduled_at || !String(scheduled_at).trim()) {
    return res.status(400).json({ error: "Please choose a date and time." });
  }

  const validFormat = ["in-person", "virtual"].includes(format) ? format : "virtual";

  let createdDate;
  let createdMessage;

  const tx = db.transaction(() => {
    // Supersede any open 'proposed' dates in this conversation
    const openProposals = db
      .prepare("SELECT id FROM knowledge_dates WHERE conversation_id = ? AND status = 'proposed'")
      .all(convoId);

    for (const p of openProposals) {
      db.prepare("UPDATE knowledge_dates SET status = 'declined', updated_at = datetime('now') WHERE id = ?").run(
        p.id
      );
    }

    // Update prior proposal message metadata to declined so UI stays consistent
    const priorMsgs = db
      .prepare("SELECT id, metadata FROM messages WHERE conversation_id = ? AND type = 'date_proposal'")
      .all(convoId);
    for (const pm of priorMsgs) {
      const meta = safeJsonParse(pm.metadata, {});
      if (meta.status === "proposed") {
        meta.status = "declined";
        db.prepare("UPDATE messages SET metadata = ? WHERE id = ?").run(JSON.stringify(meta), pm.id);
      }
    }

    const dateRes = db
      .prepare(
        `INSERT INTO knowledge_dates (conversation_id, post_id, proposer_id, scheduled_at, format, place_or_link, notes, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'proposed')`
      )
      .run(
        convoId,
        convo.post_id,
        req.user.id,
        String(scheduled_at).trim(),
        validFormat,
        place_or_link.trim(),
        notes.trim()
      );

    createdDate = db.prepare("SELECT * FROM knowledge_dates WHERE id = ?").get(dateRes.lastInsertRowid);

    const metadata = {
      date_id: createdDate.id,
      scheduled_at: createdDate.scheduled_at,
      format: createdDate.format,
      place_or_link: createdDate.place_or_link,
      notes: createdDate.notes,
      status: "proposed",
    };

    const msgRes = db
      .prepare(
        `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
         VALUES (?, ?, 'Proposed a Knowledge Date', 'date_proposal', ?)`
      )
      .run(convoId, req.user.id, JSON.stringify(metadata));

    createdMessage = formatMessageRow(
      db.prepare("SELECT * FROM messages WHERE id = ?").get(msgRes.lastInsertRowid)
    );
  });

  tx();

  const partnerId = convo.host_id === req.user.id ? convo.guest_id : convo.host_id;
  const io = req.app.get("io");
  if (io) {
    io.to(`conversation:${convoId}`).emit("message:new", createdMessage);
    io.to(`conversation:${convoId}`).emit("date:updated", {
      conversation_id: convoId,
      knowledge_date: createdDate,
    });
    io.to(`user:${partnerId}`).emit("notification:message", {
      conversation_id: convoId,
      message: createdMessage,
      sender_name: req.user.name,
    });
  }

  res.status(201).json({ knowledge_date: createdDate, message: createdMessage });
});

// Confirm, decline, or cancel a proposed Knowledge Date
router.patch("/:id/date-proposal/:dateId", requireAuth, (req, res) => {
  const convoId = Number(req.params.id);
  const dateId = Number(req.params.dateId);
  const { action } = req.body || {};

  if (!["confirm", "decline", "cancel"].includes(action)) {
    return res.status(400).json({ error: "Action must be 'confirm', 'decline', or 'cancel'." });
  }

  const convo = getAuthorizedConversation(convoId, req.user.id);
  if (!convo) return res.status(404).json({ error: "Conversation not found." });
  if (convo === "forbidden") return res.status(403).json({ error: "Access denied." });

  const kd = db
    .prepare("SELECT * FROM knowledge_dates WHERE id = ? AND conversation_id = ?")
    .get(dateId, convoId);
  if (!kd) return res.status(404).json({ error: "Knowledge Date proposal not found." });

  if ((action === "confirm" || action === "decline") && kd.proposer_id === req.user.id) {
    return res.status(400).json({ error: "Your partner needs to respond to your proposal." });
  }

  const statusMap = {
    confirm: "confirmed",
    decline: "declined",
    cancel: "cancelled",
  };
  const nextStatus = statusMap[action];

  let updatedDate;
  let sysMessage;

  const tx = db.transaction(() => {
    db.prepare(
      "UPDATE knowledge_dates SET status = ?, updated_at = datetime('now') WHERE id = ?"
    ).run(nextStatus, dateId);

    updatedDate = db.prepare("SELECT * FROM knowledge_dates WHERE id = ?").get(dateId);

    // Sync metadata on matching date_proposal message(s)
    const proposalMsgs = db
      .prepare("SELECT id, metadata FROM messages WHERE conversation_id = ? AND type = 'date_proposal'")
      .all(convoId);
    for (const pm of proposalMsgs) {
      const meta = safeJsonParse(pm.metadata, {});
      if (Number(meta.date_id) === dateId) {
        meta.status = nextStatus;
        db.prepare("UPDATE messages SET metadata = ? WHERE id = ?").run(JSON.stringify(meta), pm.id);
      }
    }

    const sysText =
      nextStatus === "confirmed"
        ? `${req.user.name} confirmed the Knowledge Date! It's on the calendar.`
        : nextStatus === "declined"
          ? `${req.user.name} suggested finding another time for the Knowledge Date.`
          : `${req.user.name} cancelled the scheduled Knowledge Date.`;

    const sysRes = db
      .prepare(
        `INSERT INTO messages (conversation_id, sender_id, content, type, metadata)
         VALUES (?, NULL, ?, 'system', '{}')`
      )
      .run(convoId, sysText);

    sysMessage = formatMessageRow(
      db.prepare("SELECT * FROM messages WHERE id = ?").get(sysRes.lastInsertRowid)
    );
  });

  tx();

  const partnerId = convo.host_id === req.user.id ? convo.guest_id : convo.host_id;
  const io = req.app.get("io");
  if (io) {
    io.to(`conversation:${convoId}`).emit("message:new", sysMessage);
    io.to(`conversation:${convoId}`).emit("date:updated", {
      conversation_id: convoId,
      knowledge_date: updatedDate,
    });
    io.to(`user:${partnerId}`).emit("date:updated", {
      conversation_id: convoId,
      knowledge_date: updatedDate,
    });
  }

  res.json({ knowledge_date: updatedDate, message: sysMessage });
});

export default router;
