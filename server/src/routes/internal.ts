import express, { type NextFunction, type Request, type Response } from "express";
import { query } from "../db.js";

const router = express.Router();

const INTERNAL_SERVICE_SECRET =
  process.env.INTERNAL_SERVICE_SECRET || "huddle-internal-dev-secret";

function requireInternalSecret(req: Request, res: Response, next: NextFunction): void {
  const provided = req.headers["x-internal-secret"];
  if (provided !== INTERNAL_SERVICE_SECRET) {
    res.status(401).json({ error: "Unauthorized internal request" });
    return;
  }
  next();
}

router.use(requireInternalSecret);

// Verify whether a user belongs to a conversation (used by socket-server before joining room)
router.get(
  "/conversations/:conversationId/members/:userId",
  async (req: Request, res: Response) => {
    try {
      const conversationId = Number(req.params.conversationId);
      const userId = Number(req.params.userId);
      if (!Number.isInteger(conversationId) || !Number.isInteger(userId)) {
        res.status(400).json({ isMember: false, error: "Invalid IDs" });
        return;
      }

      const { rows } = await query(
        "SELECT 1 FROM conversation_members WHERE conversation_id = $1 AND user_id = $2",
        [conversationId, userId]
      );
      res.json({ isMember: rows.length > 0 });
    } catch (err) {
      console.error("Internal membership check error:", err);
      res.status(500).json({ isMember: false, error: "Membership check failed" });
    }
  }
);

export default router;
