import { useState } from "react";
import { Building2, LayoutDashboard, Menu, X } from "lucide-react";
import { Link } from "react-router-dom";

export default function Header({ platformName = "Stayingforme", logo, isAdmin = false, onSubmit, onMenu }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);
  return <header className="site-header">
    <Link to="/" className="brand" aria-label={`${platformName}, accueil`}>
      <span className="brand-mark">{logo ? <img src={logo} alt="" /> : <Building2 size={20} />}</span>
      <span>{platformName}<small>VOTRE SÉJOUR AU CAMEROUN</small></span>
    </Link>
    <nav className={`desktop-nav ${menuOpen ? "is-open" : ""}`} aria-label="Navigation principale">
      <Link to="/" onClick={closeMenu}>Accueil</Link><Link to="/properties" onClick={closeMenu}>Explorer les appartements</Link><Link to="/#comment-ca-marche" onClick={closeMenu}>Comment ça marche ?</Link>
    </nav>
    <div className="header-actions">
      <button className="owner-link" onClick={() => { closeMenu(); onSubmit?.(); }}>Proposer un appartement <span>↗</span></button>
      <Link className="admin-link" to={isAdmin ? "/admin/dashboard" : "/admin/login"}><LayoutDashboard size={14} /> Administration</Link>
      <button className="mobile-menu-button" onClick={() => setMenuOpen(open => !open)} aria-label={menuOpen ? "Fermer le menu" : "Ouvrir le menu"} aria-expanded={menuOpen}>{menuOpen ? <X size={19} /> : <Menu size={19} />}</button>
    </div>
  </header>;
}
