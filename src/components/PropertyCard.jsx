import { Bath, BedDouble, MapPin, MoveUpRight } from "lucide-react";

export default function PropertyCard({ property, formatPrice, onOpen }) {
  const image = property.photos?.[0] || property.image;
  const period = property.period === "night" ? "nuit" : property.period === "week" ? "semaine" : "mois";
  const periodLabel = property.period === "night" ? "À la nuitée" : property.period === "week" ? "À la semaine" : "Au mois";
  return <article className="listing-card">
    <button className="card-image-button" onClick={() => onOpen(property)} aria-label={`Voir ${property.title}`}>
      {image && <img className="listing-image" src={image} alt={property.title} loading="lazy" />}
      {property.featured && <span className="listing-tag">À la une</span>}
      <span className="image-period">{periodLabel}</span>
      <span className={`availability-badge ${property.available === false ? "unavailable" : ""}`}>{property.available === false ? "Indisponible" : "Disponible"}</span>
    </button>
    <div className="listing-content">
      <div className="listing-location"><MapPin size={13} /> {property.city} · {property.area || property.neighborhood}</div>
      <button className="listing-title" onClick={() => onOpen(property)}>{property.title}</button>
      <div className="listing-meta"><span><BedDouble size={13} /> {property.bedrooms} chambre(s)</span><span><Bath size={13} /> {property.bathrooms} sdb</span></div>
      <div className="listing-bottom"><div className="price">{formatPrice(property.price)} <small>/{period}</small></div><button className="round-arrow" onClick={() => onOpen(property)} aria-label="Voir les détails"><MoveUpRight size={16} /></button></div>
    </div>
  </article>;
}
