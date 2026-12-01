import { requireSupabase } from "./supabase";

const VISITOR_KEY="stayingforme-visitor-id";
const UUID_PATTERN=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function visitorId() {
  try {
    let id=window.localStorage.getItem(VISITOR_KEY);
    if(!UUID_PATTERN.test(id||"")) {
      id=window.crypto.randomUUID();
      window.localStorage.setItem(VISITOR_KEY,id);
    }
    return id;
  } catch {
    return null;
  }
}

export async function recordSiteVisit() {
  const id=visitorId();
  if(!id)return;
  try {
    const {error}=await requireSupabase().from("site_visitors")
      .upsert({visitor_id:id},{onConflict:"visitor_id",ignoreDuplicates:true});
    if(error)throw error;
  } catch {
    // Analytics failures must never block the public site.
  }
}

export async function recordWhatsAppClick(propertyId) {
  const id=visitorId();
  if(!id||!UUID_PATTERN.test(String(propertyId||"")))return;
  try {
    const {error}=await requireSupabase().from("whatsapp_clicks").insert({visitor_id:id,property_id:propertyId});
    if(error)throw error;
  } catch {
    // Analytics failures must never block opening WhatsApp.
  }
}
