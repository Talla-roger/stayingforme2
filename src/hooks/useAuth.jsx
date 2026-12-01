import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { isSupabaseConfigured, supabase } from "../services/supabase";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [auth, setAuth] = useState({ session: null, user: null, isAdmin: false, loading: true, error: "" });
  const [passwordRecovery, setPasswordRecovery] = useState(false);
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
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") setPasswordRecovery(true);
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

  const signInAdmin = useCallback(async ({ email, password, captchaToken }) => {
    if (!supabase) throw new Error("Renseignez les variables Supabase avant de vous connecter.");
    const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password, options: { captchaToken } });
    if (error) throw new Error("Connexion refusée. Vérifiez l’adresse e-mail et le mot de passe.");
    const { data: isAdminAccount, error: accountError } = await supabase.rpc("is_admin_account");
    if (accountError || isAdminAccount !== true) {
      await supabase.auth.signOut({ scope: "local" });
      throw new Error("Ce compte n’a pas accès à l’espace privé.");
    }

    const { data: factors, error: factorsError } = await supabase.auth.mfa.listFactors();
    if (factorsError) throw new Error("Impossible de préparer la vérification à deux facteurs.");
    const verifiedFactor = factors?.totp?.find(factor => factor.status === "verified");
    if (verifiedFactor) {
      const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({ factorId: verifiedFactor.id });
      if (challengeError) throw new Error("Impossible de démarrer la vérification à deux facteurs.");
      return { mode: "verify", factorId: verifiedFactor.id, challengeId: challenge.id };
    }

    const unverifiedFactor = factors?.all?.find(factor => factor.factor_type === "totp" && factor.status === "unverified");
    if (unverifiedFactor) {
      const { error: cleanupError } = await supabase.auth.mfa.unenroll({ factorId: unverifiedFactor.id });
      if (cleanupError) throw new Error("Impossible de reprendre la configuration de la double authentification.");
    }
    const { data: enrollment, error: enrollmentError } = await supabase.auth.mfa.enroll({
      factorType: "totp",
      friendlyName: "Stayingforme — espace privé",
    });
    if (enrollmentError) throw new Error("Impossible de créer le second facteur. Réessayez plus tard.");
    return { mode: "enroll", factorId: enrollment.id, qrCode: enrollment.totp.qr_code, secret: enrollment.totp.secret };
  }, []);

  const requestPasswordReset = useCallback(async ({ email, captchaToken }) => {
    if (!supabase) throw new Error("Supabase n’est pas configuré.");
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/admin/login`,
      captchaToken,
    });
    if (error) throw error;
  }, []);

  const updatePassword = useCallback(async (password) => {
    if (!supabase) throw new Error("Supabase n’est pas configuré.");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    await supabase.auth.signOut({ scope: "local" });
    setPasswordRecovery(false);
  }, []);

  const verifyAdminMfa = useCallback(async ({ factorId, challengeId, code, needsChallenge }) => {
    if (!supabase) throw new Error("Supabase n’est pas configuré.");
    let activeChallengeId = challengeId;
    if (needsChallenge) {
      const { data: challenge, error } = await supabase.auth.mfa.challenge({ factorId });
      if (error) throw new Error("Impossible de démarrer la vérification. Réessayez.");
      activeChallengeId = challenge.id;
    }
    const { error: verifyError } = await supabase.auth.mfa.verify({ factorId, challengeId: activeChallengeId, code });
    if (verifyError) throw new Error("Code incorrect ou expiré. Vérifiez l’application puis réessayez.");
    const { data: isAdmin, error: roleError } = await supabase.rpc("is_admin");
    if (roleError || isAdmin !== true) {
      await supabase.auth.signOut({ scope: "local" });
      throw new Error("La vérification est réussie, mais ce compte n’a pas accès à l’espace privé.");
    }
    const { data: { session } } = await supabase.auth.getSession();
    requestId.current += 1;
    setAuth({ session, user: session?.user || null, isAdmin: true, loading: false, error: "" });
    return session;
  }, []);

  const cancelAdminLogin = useCallback(async () => {
    if (supabase) await supabase.auth.signOut({ scope: "local" });
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) throw error;
  }, []);

  return <AuthContext.Provider value={{ ...auth, signInAdmin, verifyAdminMfa, cancelAdminLogin, signOut, requestPasswordReset, updatePassword, passwordRecovery, configured: isSupabaseConfigured }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth doit être utilisé dans AuthProvider.");
  return value;
}
