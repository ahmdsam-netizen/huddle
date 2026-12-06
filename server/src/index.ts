import "dotenv/config";
import express from "express";
import cors from "cors";

import { query } from "./db.js";
import { seedIfEmpty } from "./seed.js";

import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import postRoutes from "./routes/posts.js";
import requestRoutes from "./routes/requests.js";
import conversationRoutes from "./routes/conversations.js";
import internalRoutes from "./routes/internal.js";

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

// Health check
app.get("/api/health", async (_req, res) => {
  try {
    await query("SELECT 1");
    res.json({ ok: true, service: "huddle-backend", role: "crud", database: "postgresql" });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database unavailable";
    res.status(503).json({ ok: false, service: "huddle-backend", error: message });
  }
});

// Internal service-to-service endpoints
app.use("/internal", internalRoutes);

// CRUD API Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/posts", postRoutes);
app.use("/api", requestRoutes);
app.use("/api/conversations", conversationRoutes);

const PORT = Number(process.env.PORT) || 4001;

seedIfEmpty()
  .then(() => {
    app.listen(PORT, "0.0.0.0", () => {
      console.log(`Huddle CRUD backend listening on http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  });
