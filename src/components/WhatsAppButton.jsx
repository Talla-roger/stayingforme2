import { MessageCircle } from "lucide-react";

export default function WhatsAppButton({ phone, message, onClick, children = "Contacter sur WhatsApp", className = "whatsapp-cta" }) {
  const normalized = String(phone || "").replace(/[\s+()-]/g, "");
  if (!/^237\d{9}$/.test(normalized)) return null;
  return <a className={className} href={`https://wa.me/${normalized}?text=${encodeURIComponent(message || "Bonjour, je suis intéressé par votre appartement.")}`} target="_blank" rel="noreferrer" onClick={onClick}><MessageCircle size={17} /> {children}</a>;
}
