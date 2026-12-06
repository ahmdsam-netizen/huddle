import express, { type Request, type Response } from "express";
import { query, safeJsonParse } from "../db.js";
import { optionalAuth } from "../middleware/auth.js";
import { rankFeedPosts, type FeedPostCandidate, type InterestSignals } from "../ranking.js";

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
    const myInterestMap = new Map<number, "interesting" | "not_interesting">();
    const interestSignals: InterestSignals = {
      likedTags: new Map(),
      dislikedTags: new Map(),
      likedInteractions: new Map(),
      dislikedInteractions: new Map(),
      likedAuthors: new Set(),
      dislikedAuthors: new Set(),
    };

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

      try {
        const { rows: interestRows } = await query(
          `SELECT hi.post_id, hi.preference, p.tags, p.interaction_type, p.author_id
           FROM huddle_interests hi
           JOIN posts p ON p.id = hi.post_id
           WHERE hi.user_id = $1`,
          [req.viewer.id]
        );
        for (const ir of interestRows) {
          const postId = Number(ir.post_id);
          const pref = String(ir.preference);
          if (pref !== "interesting" && pref !== "not_interesting") continue;
          myInterestMap.set(postId, pref);

          const tags = safeJsonParse<string[]>(ir.tags, []);
          const iType = String(ir.interaction_type || "learn").toLowerCase();
          const authorId = Number(ir.author_id);

          if (pref === "interesting") {
            tags.forEach((t) => {
              const norm = t.toLowerCase();
              interestSignals.likedTags.set(norm, (interestSignals.likedTags.get(norm) || 0) + 1);
            });
            interestSignals.likedInteractions.set(
              iType,
              (interestSignals.likedInteractions.get(iType) || 0) + 1
            );
            interestSignals.likedAuthors.add(authorId);
          } else {
            tags.forEach((t) => {
              const norm = t.toLowerCase();
              interestSignals.dislikedTags.set(
                norm,
                (interestSignals.dislikedTags.get(norm) || 0) + 1
              );
            });
            interestSignals.dislikedInteractions.set(
              iType,
              (interestSignals.dislikedInteractions.get(iType) || 0) + 1
            );
            interestSignals.dislikedAuthors.add(authorId);
          }
        }
      } catch {
        // huddle_interests table may still be initializing on first boot
      }
    }

    const candidates: FeedPostCandidate[] = rows.map((row) => ({
      id: Number(row.id),
      author_id: Number(row.author_id),
      title: String(row.title),
      description: String(row.description),
      tags: safeJsonParse<string[]>(row.tags, []),
      format: String(row.format),
      interaction_type: String(row.interaction_type || "learn"),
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
      my_interest: myInterestMap.get(Number(row.id)) || null,
      my_request: myReqMap.get(Number(row.id)) || null,
    }));

    const posts = rankFeedPosts(candidates, req.viewer, sortParam, interestSignals);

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
