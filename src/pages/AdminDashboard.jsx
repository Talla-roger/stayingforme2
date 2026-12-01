import { useEffect, useState } from "react";
import { Building2, CheckCircle2, Clock3, Eye, MessageCircle, Star, Users, XCircle } from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { fetchDashboardStats } from "../services/propertyService";

const metrics = [
  ["published", "Annonces publiées", Building2], ["available", "Disponibles", CheckCircle2],
  ["unavailable", "Indisponibles", Eye], ["featured", "À la une", Star],
  ["pending", "Propositions en attente", Clock3], ["accepted", "Propositions acceptées", CheckCircle2],
  ["rejected", "Propositions refusées", XCircle], ["visitors", "Visiteurs uniques estimés", Users],
  ["whatsappClicks", "Clics sur WhatsApp", MessageCircle],
];

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const { signOut } = useAuth();
  const navigate = useNavigate();
  const reload = async () => { setLoading(true); setError(""); try { setStats(await fetchDashboardStats()); } catch (err) { setError(err.message); } finally { setLoading(false); } };
  useEffect(() => { void reload(); }, []);
  const logout = async () => { try { await signOut(); navigate("/"); } catch (err) { setError(err.message); } };

  return <main className="page-wrap admin-dashboard"><div className="admin-head"><div><div className="eyebrow dark"><span/> ESPACE ADMINISTRATEUR</div><h1>Tableau de bord</h1><p>Vue d’ensemble des annonces et propositions enregistrées dans Supabase.</p></div><div className="admin-toolbar"><Link className="secondary-button" to="/admin/properties">Gérer les annonces</Link><Link className="secondary-button" to="/admin/proposals">Consulter les propositions</Link><Link className="secondary-button" to="/admin/settings">Paramètres</Link><button className="secondary-button" onClick={logout}>Déconnexion</button></div></div>
    {error&&<div className="admin-error" role="alert">{error}<button onClick={reload}>Réessayer</button></div>}
    {loading?<div className="admin-loading">Chargement des statistiques…</div>:stats&&<div className="stats-grid admin-stats">{metrics.map(([key,label,Icon])=><div key={key}><span className="metric-icon"><Icon size={18}/></span><b>{stats[key]}</b><span>{label}</span></div>)}</div>}
    <p className="technical-note">Visiteurs uniques estimés par navigateur (identifiant local, sans nom ni adresse IP). Les clics WhatsApp comptent chaque ouverture depuis un bouton d’annonce. L’accès aux opérations de données est contrôlé par Supabase Auth et les règles RLS.</p>
  </main>;
}
