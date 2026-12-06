import "dotenv/config";
import express from "express";
import cors from "cors";
import { query, waitForDb } from "./db.js";
import feedRoutes from "./routes/feed.js";

const app = express();

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: [...allowedOrigins, "http://127.0.0.1:5173", "http://localhost", "http://localhost:80"],
    credentials: true,
  })
);
app.use(express.json());

app.get("/health", async (_req, res) => {
  try {
    await query("SELECT 1");
    res.json({
      ok: true,
      service: "huddle-feed-engine",
      role: "feed",
      database: "postgresql",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database unavailable";
    res.status(503).json({ ok: false, service: "huddle-feed-engine", error: message });
  }
});

app.use("/api/posts", feedRoutes);
app.use("/api/feed", feedRoutes);

const PORT = Number(process.env.PORT) || 4002;

waitForDb()
  .then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Huddle Feed Engine listening on http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Feed Engine failed to connect to PostgreSQL:", err);
    process.exit(1);
  });
