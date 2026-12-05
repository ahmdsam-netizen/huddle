import "dotenv/config";
import http from "http";
import express from "express";
import cors from "cors";
import { Server, type Socket } from "socket.io";

import { query } from "./db.js";
import { seedIfEmpty } from "./seed.js";
import { verifyToken } from "./middleware/auth.js";

import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import postRoutes from "./routes/posts.js";
import requestRoutes from "./routes/requests.js";
import conversationRoutes from "./routes/conversations.js";

interface AuthedSocket extends Socket {
  userId?: number;
}

const app = express();
const server = http.createServer(app);

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: [...allowedOrigins, "http://127.0.0.1:5173", "http://localhost", "http://localhost:80"],
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    credentials: true,
  },
});

app.set("io", io);

app.use(
  cors({
    origin: [...allowedOrigins, "http://127.0.0.1:5173", "http://localhost", "http://localhost:80"],
    credentials: true,
  })
);
app.use(express.json());

// Socket.io auth & room joining
io.use((socket: AuthedSocket, next) => {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token) return next(new Error("Unauthorized"));
  try {
    const payload = verifyToken(token);
    socket.userId = payload.userId;
    next();
  } catch {
    next(new Error("Invalid token"));
  }
});

io.on("connection", (socket: AuthedSocket) => {
  if (socket.userId) {
    socket.join(`user:${socket.userId}`);
  }

  socket.on("conversation:join", async (conversationId: number | string) => {
    try {
      const id = Number(conversationId);
      if (!Number.isInteger(id) || !socket.userId) return;
      const { rows } = await query(
        "SELECT 1 FROM conversation_members WHERE conversation_id = $1 AND user_id = $2",
        [id, socket.userId]
      );
      if (rows.length > 0) {
        socket.join(`conversation:${id}`);
      }
    } catch {
      // ignore invalid join
    }
  });

  socket.on("conversation:leave", (conversationId: number | string) => {
    socket.leave(`conversation:${conversationId}`);
  });
});

// Health check
app.get("/api/health", async (_req, res) => {
  try {
    await query("SELECT 1");
    res.json({ ok: true, service: "huddle-server", database: "postgresql" });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Database unavailable";
    res.status(503).json({ ok: false, error: message });
  }
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/posts", postRoutes);
app.use("/api", requestRoutes);
app.use("/api/conversations", conversationRoutes);

const PORT = Number(process.env.PORT) || 4000;

seedIfEmpty()
  .then(() => {
    server.listen(PORT, "0.0.0.0", () => {
      console.log(`Huddle server listening on http://0.0.0.0:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to initialize database:", err);
    process.exit(1);
  });
