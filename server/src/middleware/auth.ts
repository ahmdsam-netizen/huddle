import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { formatUser, query } from "../db.js";

const JWT_SECRET = process.env.JWT_SECRET || "huddle-dev-secret-change-in-production";

interface JwtPayload {
  userId: number;
}

export function signToken(userId: number): string {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: "14d" });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, JWT_SECRET) as JwtPayload;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    res.status(401).json({ error: "Authentication required" });
    return;
  }
  try {
    const payload = verifyToken(token);
    const { rows } = await query("SELECT * FROM users WHERE id = $1", [payload.userId]);
    if (!rows[0]) {
      res.status(401).json({ error: "User not found" });
      return;
    }
    req.user = formatUser(rows[0]);
    next();
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
  }
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    req.user = null;
    next();
    return;
  }
  try {
    const payload = verifyToken(token);
    const { rows } = await query("SELECT * FROM users WHERE id = $1", [payload.userId]);
    req.user = formatUser(rows[0]);
  } catch {
    req.user = null;
  }
  next();
}
