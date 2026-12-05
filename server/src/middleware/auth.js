import jwt from "jsonwebtoken";
import db, { formatUser } from "../db.js";

const JWT_SECRET = process.env.JWT_SECRET || "huddle-dev-secret-change-in-production";

export function signToken(userId) {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: "14d" });
}

export function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

export function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: "Authentication required" });
  }
  try {
    const payload = verifyToken(token);
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(payload.userId);
    if (!row) {
      return res.status(401).json({ error: "User not found" });
    }
    req.user = formatUser(row);
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}

export function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const payload = verifyToken(token);
    const row = db.prepare("SELECT * FROM users WHERE id = ?").get(payload.userId);
    req.user = formatUser(row);
  } catch {
    req.user = null;
  }
  next();
}
