import { Link } from "react-router-dom";

export default function Footer({ platformName = "Stayingforme", contactEmail }) {
  return <footer className="site-footer"><Link className="footer-brand" to="/">{platformName}</Link><span>© {new Date().getFullYear()} {platformName} · Annonces immobilières au Cameroun</span>{contactEmail && <a href={`mailto:${contactEmail}`}>{contactEmail}</a>}<Link to="/">Retour en haut ↑</Link></footer>;
}
