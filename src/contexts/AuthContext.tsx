import { createContext, useContext, useEffect, useRef, useState, ReactNode } from "react";
import { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

type UserRole = "admin" | "user" | null;

interface AuthContextType {
  session: Session | null;
  user: User | null;
  role: UserRole;
  loading: boolean;
  isBlocked: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  session: null,
  user: null,
  role: null,
  loading: true,
  isBlocked: false,
  signOut: async () => {},
});

const sessionStorageKey = "studysync-active-auth";
type ActiveAuth = { userId: string; authSessionId: string; deviceSessionId: string };
const readActiveAuth = (): ActiveAuth | null => {
  try { return JSON.parse(localStorage.getItem(sessionStorageKey) || "null"); }
  catch { return null; }
};

const authSessionId = (session: Session): string => {
  try {
    const encoded = session.access_token.split(".")[1];
    const payload = JSON.parse(atob(encoded.replace(/-/g, "+").replace(/_/g, "/")));
    return payload.session_id || session.user.last_sign_in_at || session.user.id;
  } catch {
    return session.user.last_sign_in_at || session.user.id;
  }
};

export const useAuth = () => useContext(AuthContext);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>(null);
  const [loading, setLoading] = useState(true);
  const [isBlocked, setIsBlocked] = useState(false);
  const activation = useRef<Promise<void>>(Promise.resolve());
  const registeredSession = useRef<ActiveAuth | null>(null);

  const deviceId = (() => {
    const key = "studysync-device-id";
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const created = crypto.randomUUID();
    localStorage.setItem(key, created);
    return created;
  })();

  const activateSingleDeviceSession = async (nextSession: Session) => {
    const current = readActiveAuth();
    const nextAuthSessionId = authSessionId(nextSession);
    if (current?.userId === nextSession.user.id && current.authSessionId === nextAuthSessionId) {
      registeredSession.current = current;
      return;
    }
    const deviceSessionId = crypto.randomUUID();
    const { error } = await (supabase as any).from("active_sessions").upsert({
      user_id: nextSession.user.id,
      session_id: deviceSessionId,
      device_id: deviceId,
      last_seen_at: new Date().toISOString(),
    });
    if (error) throw error;
    const activeAuth = { userId: nextSession.user.id, authSessionId: nextAuthSessionId, deviceSessionId };
    localStorage.setItem(sessionStorageKey, JSON.stringify(activeAuth));
    registeredSession.current = activeAuth;
    localStorage.removeItem("studysync-session-id");
  };

  const fetchRole = async (userId: string) => {
    const { data, error } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", userId);

    if (error) {
      console.warn("StudySync could not load user roles; defaulting to user", error.message);
      setRole("user");
      return;
    }

    if (data && data.length > 0) {
      const isAdmin = data.some((r: any) => r.role === "admin");
      setRole(isAdmin ? "admin" : "user");
    } else {
      setRole("user");
    }
  };

  const fetchBlocked = async (userId: string) => {
    const { data, error } = await supabase
      .from("profiles")
      .select("is_blocked")
      .eq("id", userId)
      .single();

    if (error) {
      console.warn("StudySync could not load profile status", error.message);
      setIsBlocked(false);
      return;
    }
    setIsBlocked(data?.is_blocked ?? false);
  };

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        setSession(session);
        setUser(session?.user ?? null);

        if (session?.user) {
          if (event === "SIGNED_IN" || event === "INITIAL_SESSION") registeredSession.current = null;
          // Defer all database work so it cannot contend with Supabase's auth lock.
          setTimeout(() => {
            activation.current = activation.current.catch(() => {}).then(async () => {
              if (event === "SIGNED_IN" || event === "INITIAL_SESSION") {
                try { await activateSingleDeviceSession(session); }
                catch (error) { console.error("Session registration failed", error); }
              }
              await fetchRole(session.user.id);
              await fetchBlocked(session.user.id);
              setLoading(false);
            }).catch((error) => { console.error("Session setup failed", error); setLoading(false); });
          }, 0);
        } else {
          registeredSession.current = null;
          setRole(null);
          setIsBlocked(false);
          setLoading(false);
        }
      }
    );

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!user) return;
    let checking = false;
    let failures = 0;
    let retryAfter = 0;
    const delayAfterFailure = () => {
      failures += 1;
      retryAfter = Date.now() + Math.min(60000, 10000 * 2 ** (failures - 1));
    };
    const interval = window.setInterval(async () => {
      if (checking || !navigator.onLine || Date.now() < retryAfter) return;
      const registered = registeredSession.current;
      if (!registered || registered.userId !== user.id) return;
      const localAuth = readActiveAuth();
      if (!localAuth || localAuth.userId !== registered.userId ||
        localAuth.authSessionId !== registered.authSessionId ||
        localAuth.deviceSessionId !== registered.deviceSessionId) return;
      const localSessionId = registered.deviceSessionId;
      checking = true;
      try {
        const { data, error } = await (supabase as any)
          .from("active_sessions")
          .select("session_id")
          .eq("user_id", user.id)
          .maybeSingle();
        if (error) { delayAfterFailure(); return; }
        failures = 0;
        retryAfter = 0;
        if (data?.session_id && data.session_id !== localSessionId) {
          localStorage.removeItem(sessionStorageKey);
          await supabase.auth.signOut({ scope: "local" });
          setSession(null);
          setUser(null);
          setRole(null);
          setIsBlocked(false);
        } else if (data?.session_id === localSessionId) {
          await (supabase as any).from("active_sessions").update({ last_seen_at: new Date().toISOString() }).eq("user_id", user.id).eq("session_id", localSessionId);
        }
      } catch {
        delayAfterFailure();
      } finally {
        checking = false;
      }
    }, 10000);
    return () => window.clearInterval(interval);
  }, [user]);

  const signOut = async () => {
    const current = readActiveAuth();
    if (user && current?.userId === user.id) await (supabase as any).from("active_sessions").delete().eq("user_id", user.id).eq("session_id", current.deviceSessionId);
    localStorage.removeItem(sessionStorageKey);
    localStorage.removeItem("studysync-session-id");
    await supabase.auth.signOut({ scope: "local" });
    setSession(null);
    setUser(null);
    setRole(null);
    setIsBlocked(false);
  };

  return (
    <AuthContext.Provider value={{ session, user, role, loading, isBlocked, signOut }}>
      {children}
    </AuthContext.Provider>
  );
};
