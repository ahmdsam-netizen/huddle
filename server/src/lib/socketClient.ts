const SOCKET_SERVER_URL = (process.env.SOCKET_SERVER_URL || "http://localhost:4003").replace(
  /\/+$/,
  ""
);
const INTERNAL_SERVICE_SECRET =
  process.env.INTERNAL_SERVICE_SECRET || "huddle-internal-dev-secret";

export interface SocketEmitItem {
  rooms?: string[];
  event: string;
  payload: unknown;
}

/**
 * Dispatches one or more real-time events to the dedicated Socket.io server.
 * Failures are logged rather than thrown so CRUD writes are not rolled back by transient WS issues.
 */
export async function emitSocketEvents(events: SocketEmitItem[]): Promise<void> {
  if (events.length === 0) return;

  try {
    const res = await fetch(`${SOCKET_SERVER_URL}/internal/emit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-secret": INTERNAL_SERVICE_SECRET,
      },
      body: JSON.stringify({ events }),
      signal: AbortSignal.timeout(3000),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => "");
      console.error(`Socket server emit failed (${res.status}):`, text);
    }
  } catch (err) {
    console.error("Failed to reach socket server for emit:", err);
  }
}

export function emitSocketEvent(
  event: string,
  payload: unknown,
  rooms?: string | string[]
): Promise<void> {
  const normalizedRooms =
    typeof rooms === "string" ? [rooms] : Array.isArray(rooms) ? rooms : undefined;
  return emitSocketEvents([{ rooms: normalizedRooms, event, payload }]);
}
