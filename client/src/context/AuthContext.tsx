import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { io, type Socket } from "socket.io-client";
import { apiFetch, getToken, setToken } from "../lib/api";
import type { ConversationSummary, MyPost, User } from "../types";

interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  headline?: string;
  bio?: string;
  location?: string;
}

interface AuthContextValue {
  user: User | null;
  setUser: Dispatch<SetStateAction<User | null>>;
  demoUsers: User[];
  loading: boolean;
  socket: Socket | null;
  badges: { pendingRequests: number; unseenConversations: number };
  refreshBadges: () => Promise<void>;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: RegisterPayload) => Promise<User>;
  demoLogin: (userId: number) => Promise<User>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [demoUsers, setDemoUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);
  const [badges, setBadges] = useState({ pendingRequests: 0, unseenConversations: 0 });

  const fetchDemoUsers = useCallback(async () => {
    try {
      const data = await apiFetch<{ users: User[] }>("/auth/demo-users");
      setDemoUsers(data.users || []);
    } catch {
      // ignore if server unreachable initially
    }
  }, []);

  const refreshBadges = useCallback(async () => {
    if (!getToken()) {
      setBadges({ pendingRequests: 0, unseenConversations: 0 });
      return;
    }
    try {
      const [mineRes, convosRes] = await Promise.all([
        apiFetch<{ posts: MyPost[] }>("/posts/mine"),
        apiFetch<{ conversations: ConversationSummary[] }>("/conversations"),
      ]);
      const pendingRequests = (mineRes.posts || []).reduce(
        (acc, p) => acc + (p.requests || []).filter((r) => r.status === "pending").length,
        0
      );
      const unseenConversations = (convosRes.conversations || []).filter(
        (c) => c.has_unseen
      ).length;
      setBadges({
        pendingRequests,
        unseenConversations,
      });
    } catch {
      // ignore
    }
  }, []);

  const loadCurrentUser = useCallback(async () => {
    const token = getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const data = await apiFetch<{ user: User }>("/auth/me");
      setUser(data.user);
      await refreshBadges();
    } catch {
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, [refreshBadges]);

  useEffect(() => {
    fetchDemoUsers();
    loadCurrentUser();
  }, [fetchDemoUsers, loadCurrentUser]);

  useEffect(() => {
    const token = getToken();
    if (!user || !token) {
      setSocket(null);
      return;
    }

    const socketUrl =
      import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || undefined;
    const s = io(socketUrl, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    s.on("request:created", () => refreshBadges());
    s.on("request:updated", () => refreshBadges());
    s.on("conversation:created", () => refreshBadges());
    s.on("notification:message", () => refreshBadges());
    s.on("date:updated", () => refreshBadges());

    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [user?.id, refreshBadges]);

  const login = async (email: string, password: string): Promise<User> => {
    const data = await apiFetch<{ token: string; user: User }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setToken(data.token);
    setUser(data.user);
    await refreshBadges();
    return data.user;
  };

  const register = async (payload: RegisterPayload): Promise<User> => {
    const data = await apiFetch<{ token: string; user: User }>("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setToken(data.token);
    setUser(data.user);
    await refreshBadges();
    return data.user;
  };

  const demoLogin = async (userId: number): Promise<User> => {
    const data = await apiFetch<{ token: string; user: User }>("/auth/demo-login", {
      method: "POST",
      body: JSON.stringify({ userId }),
    });
    setToken(data.token);
    setUser(data.user);
    await refreshBadges();
    return data.user;
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    setBadges({ pendingRequests: 0, unseenConversations: 0 });
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        demoUsers,
        loading,
        socket,
        badges,
        refreshBadges,
        login,
        register,
        demoLogin,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
