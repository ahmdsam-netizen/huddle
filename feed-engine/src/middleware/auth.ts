import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { query, safeJsonParse } from "../db.js";

const JWT_SECRET = process.env.JWT_SECRET || "huddle-dev-secret-change-in-production";

export interface FeedViewer {
  id: number;
  can_share: string[];
  want_to_learn: string[];
  location: string;
}

declare global {
  namespace Express {
    interface Request {
      viewer?: FeedViewer | null;
    }
  }
}

interface JwtPayload {
  userId: number;
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) {
    req.viewer = null;
    next();
    return;
  }

  try {
    const payload = jwt.verify(token, JWT_SECRET) as JwtPayload;
    const { rows } = await query(
      "SELECT id, can_share, want_to_learn, location FROM users WHERE id = $1",
      [payload.userId]
    );
    const row = rows[0];
    req.viewer = row
      ? {
          id: Number(row.id),
          can_share: safeJsonParse<string[]>(row.can_share, []),
          want_to_learn: safeJsonParse<string[]>(row.want_to_learn, []),
          location: String(row.location || ""),
        }
      : null;
  } catch {
    req.viewer = null;
  }

  next();
}
