import "dotenv/config";
import http from "http";
import express from "express";
import cors from "cors";
import { Server } from "socket.io";

import db from "./db.js";
import { seedIfEmpty } from "./seed.js";
import { verifyToken } from "./middleware/auth.js";

import authRoutes from "./routes/auth.js";
import userRoutes from "./routes/users.js";
import postRoutes from "./routes/posts.js";
import requestRoutes from "./routes/requests.js";
import conversationRoutes from "./routes/conversations.js";

seedIfEmpty();

const app = express();
const server = http.createServer(app);

const CLIENT_ORIGIN = process.env.CLIENT_URL || "http://localhost:5173";

const io = new Server(server, {
  cors: {
    origin: [CLIENT_ORIGIN, "http://127.0.0.1:5173"],
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    credentials: true,
  },
});

app.set("io", io);

app.use(
  cors({
    origin: [CLIENT_ORIGIN, "http://127.0.0.1:5173"],
    credentials: true,
  })
);
app.use(express.json());

// Socket.io auth & room joining
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error("Unauthorized"));
  try {
    const payload = verifyToken(token);
    socket.userId = payload.userId;
    next();
  } catch {
    next(new Error("Invalid token"));
  }
});

io.on("connection", (socket) => {
  socket.join(`user:${socket.userId}`);

  socket.on("conversation:join", (conversationId) => {
    const convo = db
      .prepare("SELECT host_id, guest_id FROM conversations WHERE id = ?")
      .get(Number(conversationId));
    if (convo && (convo.host_id === socket.userId || convo.guest_id === socket.userId)) {
      socket.join(`conversation:${conversationId}`);
    }
  });

  socket.on("conversation:leave", (conversationId) => {
    socket.leave(`conversation:${conversationId}`);
  });
});

// Health check
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "huddle-server" });
});

// API Routes
app.use("/api/auth", authRoutes);
app.use("/api/users", userRoutes);
app.use("/api/posts", postRoutes);
app.use("/api", requestRoutes);
app.use("/api/conversations", conversationRoutes);

const PORT = Number(process.env.PORT) || 4000;
server.listen(PORT, () => {
  console.log(`Huddle server listening on http://localhost:${PORT}`);
});
