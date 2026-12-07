import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export default function ImageGallery({ images = [], title = "Appartement" }) {
  const photos = images.filter(Boolean).slice(0, 3);
  const [active, setActive] = useState(0);
  const touchStart = useRef(null);
  if (!photos.length) return <div className="image-gallery-empty">Aucune photo disponible</div>;

  const count = photos.length;
  const current = ((active % count) + count) % count;
  const show = index => setActive(((index % count) + count) % count);

  const onKeyDown = event => {
    if (count < 2) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      show(current + 1);
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      show(current - 1);
    }
  };

  const onTouchStart = event => {
    touchStart.current = event.changedTouches[0]?.clientX ?? null;
  };

  const onTouchEnd = event => {
    if (touchStart.current == null || count < 2) return;
    const delta = (event.changedTouches[0]?.clientX ?? touchStart.current) - touchStart.current;
    touchStart.current = null;
    if (delta <= -40) show(current + 1);
    if (delta >= 40) show(current - 1);
  };

  return (
    <div
      className={count > 1 ? "image-gallery" : "image-gallery single"}
      tabIndex={count > 1 ? 0 : undefined}
      onKeyDown={onKeyDown}
      aria-label={`Photos de ${title}`}
    >
      <div className="image-gallery-stage" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        <img className="image-gallery-main" src={photos[current]} alt={`${title}, photo ${current + 1} sur ${count}`} />
        {count > 1 && (
          <>
            <button type="button" className="image-gallery-nav prev" onClick={() => show(current - 1)} aria-label="Photo précédente">
              <ChevronLeft size={22} />
            </button>
            <button type="button" className="image-gallery-nav next" onClick={() => show(current + 1)} aria-label="Photo suivante">
              <ChevronRight size={22} />
            </button>
            <p className="image-gallery-count" aria-live="polite">{current + 1} / {count}</p>
          </>
        )}
      </div>
      {count > 1 && (
        <div className="image-gallery-thumbs" role="tablist" aria-label="Choisir une photo">
          {photos.map((src, index) => (
            <button
              type="button"
              role="tab"
              aria-selected={current === index}
              className={current === index ? "active" : ""}
              key={src + index}
              onClick={() => show(index)}
              aria-label={`Afficher la photo ${index + 1}`}
            >
              <img src={src} alt="" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
