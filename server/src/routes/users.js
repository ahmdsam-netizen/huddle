import express from "express";
import db, { formatPost, formatUser, safeJsonParse } from "../db.js";
import { optionalAuth, requireAuth } from "../middleware/auth.js";

const router = express.Router();

// Get current user's upcoming & past Knowledge Dates
router.get("/me/dates", requireAuth, (req, res) => {
  const rows = db
    .prepare(
      `SELECT kd.*,
              p.title AS post_title,
              c.host_id,
              c.guest_id,
              CASE WHEN c.host_id = ? THEN guest.id ELSE host.id END AS partner_id,
              CASE WHEN c.host_id = ? THEN guest.name ELSE host.name END AS partner_name,
              CASE WHEN c.host_id = ? THEN guest.avatar_color ELSE host.avatar_color END AS partner_avatar_color,
              CASE WHEN c.host_id = ? THEN guest.headline ELSE host.headline END AS partner_headline
       FROM knowledge_dates kd
       JOIN conversations c ON c.id = kd.conversation_id
       JOIN posts p ON p.id = kd.post_id
       JOIN users host ON host.id = c.host_id
       JOIN users guest ON guest.id = c.guest_id
       WHERE (c.host_id = ? OR c.guest_id = ?)
         AND kd.status IN ('proposed', 'confirmed')
       ORDER BY kd.scheduled_at ASC`
    )
    .all(req.user.id, req.user.id, req.user.id, req.user.id, req.user.id, req.user.id);

  res.json({ dates: rows });
});

// Update current user's profile
router.put("/me", requireAuth, (req, res) => {
  const {
    name,
    headline,
    bio,
    location,
    can_share,
    want_to_learn,
    avatar_color,
  } = req.body || {};

  const current = db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id);
  if (!current) return res.status(404).json({ error: "User not found" });

  const cleanTags = (arr, fallback) => {
    if (!Array.isArray(arr)) return fallback;
    return arr
      .map((t) => String(t).trim())
      .filter(Boolean)
      .slice(0, 12);
  };

  const updatedName = name?.trim() ? name.trim() : current.name;
  const updatedHeadline = typeof headline === "string" ? headline.trim() : current.headline;
  const updatedBio = typeof bio === "string" ? bio.trim() : current.bio;
  const updatedLocation = typeof location === "string" ? location.trim() : current.location;
  const updatedColor = typeof avatar_color === "string" && avatar_color.trim()
    ? avatar_color.trim()
    : current.avatar_color;

  const currentShare = safeJsonParse(current.can_share, []);
  const currentLearn = safeJsonParse(current.want_to_learn, []);

  db.prepare(
    `UPDATE users
     SET name = ?, headline = ?, bio = ?, location = ?, avatar_color = ?, can_share = ?, want_to_learn = ?
     WHERE id = ?`
  ).run(
    updatedName,
    updatedHeadline,
    updatedBio,
    updatedLocation,
    updatedColor,
    JSON.stringify(cleanTags(can_share, currentShare)),
    JSON.stringify(cleanTags(want_to_learn, currentLearn)),
    req.user.id
  );

  const user = formatUser(db.prepare("SELECT * FROM users WHERE id = ?").get(req.user.id));
  res.json({ user });
});

// Public profile by ID
router.get("/:id", optionalAuth, (req, res) => {
  const userId = Number(req.params.id);
  const row = db.prepare("SELECT * FROM users WHERE id = ?").get(userId);
  if (!row) {
    return res.status(404).json({ error: "User not found" });
  }

  const user = formatUser(row);
  const postRows = db
    .prepare("SELECT * FROM posts WHERE author_id = ? AND status = 'open' ORDER BY created_at DESC")
    .all(userId);

  const confirmedDatesCount = db
    .prepare(
      `SELECT COUNT(*) AS count
       FROM knowledge_dates kd
       JOIN conversations c ON c.id = kd.conversation_id
       WHERE (c.host_id = ? OR c.guest_id = ?) AND kd.status = 'confirmed'`
    )
    .get(userId, userId).count;

  const totalPostsCount = db
    .prepare("SELECT COUNT(*) AS count FROM posts WHERE author_id = ?")
    .get(userId).count;

  res.json({
    user,
    stats: {
      confirmed_dates: confirmedDatesCount,
      total_posts: totalPostsCount,
    },
    posts: postRows.map(formatPost),
  });
});

export default router;
