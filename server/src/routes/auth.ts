import express, { type Request, type Response } from "express";
import bcrypt from "bcryptjs";
import { formatUser, query } from "../db.js";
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

router.post("/register", async (req: Request, res: Response) => {
  try {
    const { name, email, password, headline = "", bio = "", location = "" } = (req.body || {}) as {
      name?: string;
      email?: string;
      password?: string;
      headline?: string;
      bio?: string;
      location?: string;
    };

    if (!name?.trim() || !email?.trim() || !password || password.length < 6) {
      res.status(400).json({
        error: "Name, valid email, and a password of at least 6 characters are required.",
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await query("SELECT id FROM users WHERE email = $1", [normalizedEmail]);
    if (existing.rows.length > 0) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }

    const passwordHash = bcrypt.hashSync(password, 10);
    const avatarColor = AVATAR_PALETTE[Math.floor(Math.random() * AVATAR_PALETTE.length)];

    const { rows } = await query(
      `INSERT INTO users (name, email, password_hash, avatar_color, headline, bio, location)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        name.trim(),
        normalizedEmail,
        passwordHash,
        avatarColor,
        headline.trim(),
        bio.trim(),
        location.trim(),
      ]
    );

    const user = formatUser(rows[0])!;
    const token = signToken(user.id);
    res.status(201).json({ token, user });
  } catch (err) {
    console.error("Register error:", err);
    res.status(500).json({ error: "Registration failed." });
  }
});

router.post("/login", async (req: Request, res: Response) => {
  try {
    const { email, password } = (req.body || {}) as { email?: string; password?: string };
    if (!email?.trim() || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }

    const { rows } = await query("SELECT * FROM users WHERE email = $1", [
      email.trim().toLowerCase(),
    ]);
    const row = rows[0];
    if (!row || !bcrypt.compareSync(password, String(row.password_hash))) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    const user = formatUser(row)!;
    const token = signToken(user.id);
    res.json({ token, user });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({ error: "Login failed." });
  }
});

router.get("/me", requireAuth, (req: Request, res: Response) => {
  res.json({ user: req.user });
});

router.get("/demo-users", async (_req: Request, res: Response) => {
  try {
    const { rows } = await query(
      "SELECT * FROM users WHERE email LIKE '%@huddle.local' ORDER BY id ASC"
    );
    res.json({ users: rows.map((r) => formatUser(r)).filter(Boolean) });
  } catch (err) {
    console.error("Demo users error:", err);
    res.status(500).json({ error: "Failed to load demo users." });
  }
});

router.post("/demo-login", async (req: Request, res: Response) => {
  try {
    const { userId } = (req.body || {}) as { userId?: number | string };
    const { rows } = await query(
      "SELECT * FROM users WHERE id = $1 AND email LIKE '%@huddle.local'",
      [Number(userId)]
    );
    if (!rows[0]) {
      res.status(404).json({ error: "Demo user not found." });
      return;
    }
    const user = formatUser(rows[0])!;
    const token = signToken(user.id);
    res.json({ token, user });
  } catch (err) {
    console.error("Demo login error:", err);
    res.status(500).json({ error: "Demo login failed." });
  }
});

export default router;
