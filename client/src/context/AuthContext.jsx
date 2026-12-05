import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { io } from "socket.io-client";
import { apiFetch, getToken, setToken } from "../lib/api";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [demoUsers, setDemoUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [socket, setSocket] = useState(null);
  const [badges, setBadges] = useState({ pendingRequests: 0, conversations: 0 });

  const fetchDemoUsers = useCallback(async () => {
    try {
      const data = await apiFetch("/auth/demo-users");
      setDemoUsers(data.users || []);
    } catch {
      // ignore if server unreachable initially
    }
  }, []);

  const refreshBadges = useCallback(async () => {
    if (!getToken()) {
      setBadges({ pendingRequests: 0, conversations: 0 });
      return;
    }
    try {
      const [mineRes, convosRes] = await Promise.all([
        apiFetch("/posts/mine"),
        apiFetch("/conversations"),
      ]);
      const pendingRequests = (mineRes.posts || []).reduce(
        (acc, p) => acc + (p.requests || []).filter((r) => r.status === "pending").length,
        0
      );
      setBadges({
        pendingRequests,
        conversations: (convosRes.conversations || []).length,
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
      const data = await apiFetch("/auth/me");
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

  // Connect Socket.io whenever authenticated user changes
  useEffect(() => {
    const token = getToken();
    if (!user || !token) {
      setSocket(null);
      return;
    }

    const socketUrl = import.meta.env.VITE_API_URL || undefined;
    const s = io(socketUrl, {
      auth: { token },
      transports: ["websocket", "polling"],
    });

    s.on("request:created", () => refreshBadges());
    s.on("request:updated", () => refreshBadges());
    s.on("conversation:created", () => refreshBadges());

    setSocket(s);
    return () => {
      s.disconnect();
    };
  }, [user?.id, refreshBadges]);

  const login = async (email, password) => {
    const data = await apiFetch("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setToken(data.token);
    setUser(data.user);
    await refreshBadges();
    return data.user;
  };

  const register = async (payload) => {
    const data = await apiFetch("/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    setToken(data.token);
    setUser(data.user);
    await refreshBadges();
    return data.user;
  };

  const demoLogin = async (userId) => {
    const data = await apiFetch("/auth/demo-login", {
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
    setBadges({ pendingRequests: 0, conversations: 0 });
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

export function useAuth() {
  return useContext(AuthContext);
}
