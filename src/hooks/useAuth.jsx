import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { isSupabaseConfigured, supabase } from "../services/supabase";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({ session: null, user: null, isAdmin: false, loading: true, error: "" });
  const requestId = useRef(0);

  const verifyRole = useCallback(async (session) => {
    const id = ++requestId.current;
    if (!session?.user) {
      setAuth({ session: null, user: null, isAdmin: false, loading: false, error: "" });
      return false;
    }
    setAuth(current => ({ ...current, session, user: session.user, isAdmin: false, loading: true, error: "" }));
    if (!supabase) return false;
    const { data, error } = await supabase.rpc("is_admin");
    if (requestId.current !== id) return false;
    const isAdmin = !error && data === true;
    setAuth({ session, user: session.user, isAdmin, loading: false, error: error?.message || "" });
    return isAdmin;
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuth({ session: null, user: null, isAdmin: false, loading: false, error: "Supabase n’est pas configuré." });
      return undefined;
    }

    let mounted = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      // Defer role verification so no async Supabase call runs inside the auth callback.
      queueMicrotask(() => { if (mounted) void verifyRole(session); });
    });
    void supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) setAuth({ session: null, user: null, isAdmin: false, loading: false, error: error.message });
      else void verifyRole(data.session);
    });

    return () => { mounted = false; requestId.current += 1; subscription.unsubscribe(); };
  }, [verifyRole]);

  const signInAdmin = useCallback(async ({ email, password }) => {
    if (!supabase) throw new Error("Renseignez les variables Supabase avant de vous connecter.");
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error("Connexion refusée. Vérifiez l’adresse e-mail et le mot de passe.");
    const { data: isAdmin, error: roleError } = await supabase.rpc("is_admin");
    if (roleError || isAdmin !== true) {
      await supabase.auth.signOut({ scope: "local" });
      throw new Error("Ce compte n’a pas le rôle administrateur.");
    }
    requestId.current += 1;
    setAuth({ session: data.session, user: data.session.user, isAdmin: true, loading: false, error: "" });
    return data.session;
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw error;
  }, []);

  return <AuthContext.Provider value={{ ...auth, signInAdmin, signOut, configured: isSupabaseConfigured }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth doit être utilisé dans AuthProvider.");
  return value;
}
