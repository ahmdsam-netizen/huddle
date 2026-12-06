import express, { type Request, type Response } from "express";
import { query, safeJsonParse } from "../db.js";
import { optionalAuth } from "../middleware/auth.js";
import { rankFeedPosts, type FeedPostCandidate } from "../ranking.js";

const router = express.Router();

// Feed generation endpoint (served for GET /api/posts and GET /api/feed)
router.get("/", optionalAuth, async (req: Request, res: Response) => {
  try {
    const status = typeof req.query.status === "string" ? req.query.status : "open";
    const sortParam = req.query.sort === "recent" ? "recent" : "recommended";

    let sql = `
      SELECT p.*,
             u.name AS author_name,
             u.headline AS author_headline,
             u.avatar_color AS author_avatar_color,
             u.location AS author_location,
             c.id AS group_conversation_id,
             (SELECT COUNT(*)::int FROM huddle_requests hr WHERE hr.post_id = p.id) AS request_count,
             (SELECT COUNT(*)::int FROM huddle_requests hr WHERE hr.post_id = p.id AND hr.status = 'approved') AS approved_count,
             (SELECT COUNT(*)::int FROM huddle_requests hr WHERE hr.post_id = p.id AND hr.status = 'pending') AS pending_count
      FROM posts p
      JOIN users u ON u.id = p.author_id
      LEFT JOIN conversations c ON c.post_id = p.id
      WHERE 1=1
    `;
    const params: unknown[] = [];

    if (status && status !== "all") {
      params.push(status);
      sql += ` AND p.status = $${params.length}`;
    }

    sql += " ORDER BY p.created_at DESC, p.id DESC";

    const { rows } = await query(sql, params);

    const myReqMap = new Map<
      number,
      { id: number; status: string; note: string; conversation_id: number | null }
    >();

    if (req.viewer) {
      const { rows: myReqs } = await query(
        `SELECT hr.*, c.id AS conversation_id
         FROM huddle_requests hr
         LEFT JOIN conversations c ON c.post_id = hr.post_id
         WHERE hr.requester_id = $1`,
        [req.viewer.id]
      );
      for (const r of myReqs) {
        myReqMap.set(Number(r.post_id), {
          id: Number(r.id),
          status: String(r.status),
          note: String(r.note || ""),
          conversation_id:
            r.status === "approved" && r.conversation_id ? Number(r.conversation_id) : null,
        });
      }
    }

    const candidates: FeedPostCandidate[] = rows.map((row) => ({
      id: Number(row.id),
      author_id: Number(row.author_id),
      title: String(row.title),
      description: String(row.description),
      tags: safeJsonParse<string[]>(row.tags, []),
      format: String(row.format),
      location_or_link: String(row.location_or_link || ""),
      availability: String(row.availability || ""),
      max_members: Number(row.max_members || 6),
      status: String(row.status),
      created_at: row.created_at as Date | string,
      author: {
        id: Number(row.author_id),
        name: String(row.author_name),
        headline: String(row.author_headline || ""),
        avatar_color: String(row.author_avatar_color),
        location: String(row.author_location || ""),
      },
      group_conversation_id: row.group_conversation_id ? Number(row.group_conversation_id) : null,
      request_count: Number(row.request_count),
      approved_count: Number(row.approved_count),
      pending_count: Number(row.pending_count),
      my_request: myReqMap.get(Number(row.id)) || null,
    }));

    const posts = rankFeedPosts(candidates, req.viewer, sortParam);

    res.json({
      posts,
      meta: {
        engine: "huddle-feed-engine",
        sort: sortParam,
        total: posts.length,
      },
    });
  } catch (err) {
    console.error("Feed engine error:", err);
    res.status(500).json({ error: "Failed to generate feed." });
  }
});

export default router;
