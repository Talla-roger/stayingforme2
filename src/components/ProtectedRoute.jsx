import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";

export default function ProtectedRoute() {
  const { loading, isAdmin } = useAuth();
  if (loading) return <main className="page-wrap auth-loading" aria-live="polite">Vérification de la session administrateur…</main>;
  if (!isAdmin) return <Navigate to="/admin/login" replace />;
  return <Outlet />;
}
