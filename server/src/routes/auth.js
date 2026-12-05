import express from "express";
import bcrypt from "bcryptjs";
import db, { formatUser } from "../db.js";
import { requireAuth, signToken } from "../middleware/auth.js";

const router = express.Router();

const AVATAR_PALETTE = [
  "#C85A3A",
  "#3D6B5E",
  "#8E5572",
  "#3B5998",
  "#B5651D",
  "#4A6B82",
  "#6B5B95",
];

router.post("/register", (req, res) => {
  const { name, email, password, headline = "", bio = "", location = "" } = req.body || {};

  if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
    return res.status(400).json({
      error: "Name, valid email, and a password of at least 6 characters are required.",
    });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(normalizedEmail);
  if (existing) {
    return res.status(409).json({ error: "An account with this email already exists." });
  }

  const passwordHash = bcrypt.hashSync(password, 10);
  const avatarColor = AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];

  const result = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, avatar_color, headline, bio, location)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      name.trim(),
      normalizedEmail,
      passwordHash,
      avatarColor,
      headline.trim(),
      bio.trim(),
      location.trim()
    );

  const user = formatUser(db.prepare("SELECT * FROM users WHERE id = ?").get(result.lastInsertRowid));
  const token = signToken(user.id);
  res.status(201).json({ token, user });
});

router.post("/login", (req, res) => {
  const { email, password } = req.body || {};
  if (!email?.trim() || !password) {
    return res.status(400).json({ error: "Email and password are required." });
  }

  const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email.trim().toLowerCase());
  if (!row || !bcrypt.compareSync(password, row.password_hash)) {
    return res.status(401).json({ error: "Invalid email or password." });
  }

  const user = formatUser(row);
  const token = signToken(user.id);
  res.json({ token, user });
});

router.get("/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.get("/demo-users", (_req, res) => {
  const rows = db
    .prepare("SELECT * FROM users WHERE email LIKE '%@huddle.local' ORDER BY id ASC")
    .all();
  res.json({ users: rows.map(formatUser) });
});

router.post("/demo-login", (req, res) => {
  const { userId } = req.body || {};
  const row = db
    .prepare("SELECT * FROM users WHERE id = ? AND email LIKE '%@huddle.local'")
    .get(userId);
  if (!row) {
    return res.status(404).json({ error: "Demo user not found." });
  }
  const user = formatUser(row);
  const token = signToken(user.id);
  res.json({ token, user });
});

export default router;
