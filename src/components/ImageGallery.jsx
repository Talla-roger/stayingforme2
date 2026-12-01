import { useState } from "react";

export default function ImageGallery({ images = [], title = "Appartement" }) {
  const photos = images.filter(Boolean).slice(0, 3);
  const [active, setActive] = useState(0);
  if (!photos.length) return <div className="image-gallery-empty">Aucune photo disponible</div>;
  return <div className="image-gallery"><img className="image-gallery-main" src={photos[active]} alt={`${title}, photo ${active + 1}`} />{photos.length > 1 && <div className="image-gallery-thumbs">{photos.map((src, index) => <button type="button" className={active === index ? "active" : ""} key={src + index} onClick={() => setActive(index)} aria-label={`Afficher la photo ${index + 1}`}><img src={src} alt="" /></button>)}</div>}</div>;
}
