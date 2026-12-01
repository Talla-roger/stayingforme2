import { createClient } from "@supabase/supabase-js";

const configuredSupabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Supabase clients need the project API root. If the REST endpoint was copied
// instead (…/rest/v1), Auth requests get routed into PostgREST and fail with
// PGRST125: "Invalid path specified in request URL".
const supabaseUrl = configuredSupabaseUrl?.trim()
  .replace(/\/(?:rest|auth)\/v1\/?$/i, "")
  .replace(/\/+$/, "");

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);
export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        detectSessionInUrl: true,
        persistSession: true,
      },
    })
  : null;

export function requireSupabase() {
  if (!supabase) {
    throw new Error("Supabase n'est pas configuré. Copiez .env.example vers .env.local et renseignez les variables du projet.");
  }
  return supabase;
}
