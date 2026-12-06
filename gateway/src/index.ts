import "dotenv/config";
import http from "http";
import type { IncomingMessage } from "http";
import express, { type Request, type Response } from "express";
import cors from "cors";
import { createProxyMiddleware } from "http-proxy-middleware";

const BACKEND_URL = (process.env.BACKEND_URL || "http://localhost:4001").replace(/\/+$/, "");
const FEED_ENGINE_URL = (process.env.FEED_ENGINE_URL || "http://localhost:4002").replace(/\/+$/, "");
const SOCKET_SERVER_URL = (process.env.SOCKET_SERVER_URL || "http://localhost:4003").replace(/\/+$/, "");

const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const app = express();
const server = http.createServer(app);

app.use(
  cors({
    origin: [...allowedOrigins, "http://127.0.0.1:5173", "http://localhost", "http://localhost:80"],
    credentials: true,
  })
);

function isFeedRequest(pathname: string, req: IncomingMessage): boolean {
  if (req.method !== "GET") return false;
  const cleanPath = pathname.split("?")[0];
  return (
    cleanPath === "/api/posts" ||
    cleanPath === "/api/feed" ||
    cleanPath.startsWith("/api/feed/")
  );
}

async function checkService(url: string): Promise<{ ok: boolean; status?: number; details?: unknown; error?: string }> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
    const data = await res.json().catch(() => ({}));
    return {
      ok: res.ok,
      status: res.status,
      details: data,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Service unreachable",
    };
  }
}

// Aggregated Gateway health check
app.get("/api/health", async (_req: Request, res: Response) => {
  const [backend, feedEngine, socketServer] = await Promise.all([
    checkService(`${BACKEND_URL}/api/health`),
    checkService(`${FEED_ENGINE_URL}/health`),
    checkService(`${SOCKET_SERVER_URL}/health`),
  ]);

  const allHealthy = backend.ok && feedEngine.ok && socketServer.ok;
  res.status(allHealthy ? 200 : 503).json({
    ok: allHealthy,
    service: "huddle-gateway",
    upstreams: {
      backend,
      feedEngine,
      socketServer,
    },
  });
});

// Route 1: Feed Engine (GET /api/posts, GET /api/feed*)
const feedProxy = createProxyMiddleware({
  target: FEED_ENGINE_URL,
  changeOrigin: true,
  pathFilter: isFeedRequest,
  on: {
    proxyRes: (proxyRes) => {
      proxyRes.headers["x-served-by"] = "huddle-feed-engine";
    },
    error: (_err, _req, res) => {
      if ("writeHead" in res && !res.headersSent) {
        res.writeHead(502, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Feed engine unavailable" }));
      }
    },
  },
});

// Route 2: Socket.io Server (/socket.io/* HTTP polling & WebSocket upgrades)
const socketProxy = createProxyMiddleware({
  target: SOCKET_SERVER_URL,
  changeOrigin: true,
  ws: true,
  pathFilter: "/socket.io",
  on: {
    error: (_err, _req, res) => {
      if ("writeHead" in res && !res.headersSent) {
        res.writeHead(502, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Socket server unavailable" }));
      }
    },
  },
});

// Route 3: Main Backend CRUD Server (/api/auth, /api/users, /api/posts/* mutations, /api/requests, /api/conversations)
const backendProxy = createProxyMiddleware({
  target: BACKEND_URL,
  changeOrigin: true,
  pathFilter: (pathname, req) => pathname.startsWith("/api") && !isFeedRequest(pathname, req),
  on: {
    proxyRes: (proxyRes) => {
      proxyRes.headers["x-served-by"] = "huddle-backend-crud";
    },
    error: (_err, _req, res) => {
      if ("writeHead" in res && !res.headersSent) {
        res.writeHead(502, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Main backend server unavailable" }));
      }
    },
  },
});

app.use(feedProxy);
app.use(socketProxy);
app.use(backendProxy);

// Explicitly forward WebSocket upgrades on /socket.io to the Socket Server
server.on("upgrade", (req, socket, head) => {
  if (req.url?.startsWith("/socket.io")) {
    socketProxy.upgrade(req, socket as import("net").Socket, head);
  }
});

const PORT = Number(process.env.PORT) || 4000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Huddle API Gateway listening on http://0.0.0.0:${PORT}`);
  console.log(`  -> Main Backend (CRUD): ${BACKEND_URL}`);
  console.log(`  -> Feed Engine:         ${FEED_ENGINE_URL}`);
  console.log(`  -> Socket Server (WS):  ${SOCKET_SERVER_URL}`);
});
