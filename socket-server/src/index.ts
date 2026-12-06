import "dotenv/config";
import http from "http";
import express, { type Request, type Response } from "express";
import cors from "cors";
import jwt from "jsonwebtoken";
import { Server, type Socket } from "socket.io";

interface JwtPayload {
  userId: number;
}

interface AuthedSocket extends Socket {
  userId?: number;
}

interface EmitItem {
  rooms?: string[];
  event: string;
  payload: unknown;
}

const JWT_SECRET = process.env.JWT_SECRET || "huddle-dev-secret-change-in-production";
const BACKEND_URL = (process.env.BACKEND_URL || "http://localhost:4001").replace(/\/+$/, "");
const INTERNAL_SERVICE_SECRET =
  process.env.INTERNAL_SERVICE_SECRET || "huddle-internal-dev-secret";

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const corsOrigins = [
  ...allowedOrigins,
  "http://127.0.0.1:5173",
  "http://localhost",
  "http://localhost:80",
];

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: corsOrigins,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    credentials: true,
  },
});

app.use(
  cors({
    origin: corsOrigins,
    credentials: true,
  })
);
app.use(express.json());

// Socket.io JWT auth middleware
io.use((socket: AuthedSocket, next) => {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token) return next(new Error("Unauthorized"));
  try {
    const payload = jwt.verify(token, JWT_SECRET) as JwtPayload;
    socket.userId = payload.userId;
    next();
  } catch {
    next(new Error("Invalid token"));
  }
});

async function isConversationMember(conversationId: number, userId: number): Promise<boolean> {
  try {
    const res = await fetch(
      `${BACKEND_URL}/internal/conversations/${conversationId}/members/${userId}`,
      {
        headers: {
          "x-internal-secret": INTERNAL_SERVICE_SECRET,
        },
        signal: AbortSignal.timeout(3000),
      }
    );
    if (!res.ok) return false;
    const data = (await res.json()) as { isMember?: boolean };
    return Boolean(data.isMember);
  } catch (err) {
    console.error("Conversation membership check failed:", err);
    return false;
  }
}

io.on("connection", (socket: AuthedSocket) => {
  if (socket.userId) {
    socket.join(`user:${socket.userId}`);
  }

  socket.on("conversation:join", async (conversationId: number | string) => {
    const id = Number(conversationId);
    if (!Number.isInteger(id) || !socket.userId) return;
    const allowed = await isConversationMember(id, socket.userId);
    if (allowed) {
      socket.join(`conversation:${id}`);
    }
  });

  socket.on("conversation:leave", (conversationId: number | string) => {
    socket.leave(`conversation:${conversationId}`);
  });
});

// Internal event dispatch endpoint called by the CRUD backend & feed engine
app.post("/internal/emit", (req: Request, res: Response) => {
  const secret = req.headers["x-internal-secret"];
  if (secret !== INTERNAL_SERVICE_SECRET) {
    res.status(401).json({ error: "Unauthorized internal request" });
    return;
  }

  const body = (req.body || {}) as {
    events?: EmitItem[];
    rooms?: string[];
    event?: string;
    payload?: unknown;
  };

  const items: EmitItem[] = Array.isArray(body.events)
    ? body.events
    : body.event
      ? [{ rooms: body.rooms, event: body.event, payload: body.payload }]
      : [];

  let emitted = 0;
  for (const item of items) {
    if (!item?.event) continue;
    const rooms = Array.isArray(item.rooms)
      ? item.rooms.map((r) => String(r).trim()).filter(Boolean)
      : [];

    if (rooms.length === 0) {
      io.emit(item.event, item.payload);
    } else {
      let emitter = io.to(rooms[0]);
      for (let i = 1; i < rooms.length; i++) {
        emitter = emitter.to(rooms[i]);
      }
      emitter.emit(item.event, item.payload);
    }
    emitted += 1;
  }

  res.json({ ok: true, emitted });
});

app.get("/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: "huddle-socket-server",
    role: "realtime",
    connections: io.engine.clientsCount,
  });
});

const PORT = Number(process.env.PORT) || 4003;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Huddle Socket.io server listening on http://0.0.0.0:${PORT}`);
});
