import './Slot.css';

// Shows your image when `src` is set, otherwise a labelled placeholder.
export function LogoSlot({ src, alt = 'Logo' }) {
  if (src) return <img className="logo-img" src={src} alt={alt} />;
  return (
    <div className="slot slot--logo" role="img" aria-label="Logo placeholder">
      Your logo <small>160 × 40</small>
    </div>
  );
}

export function ImageSlot({ src, alt = '', label = 'Image', size = '', className = '' }) {
  if (src) return <img className={`image-img ${className}`} src={src} alt={alt} />;
  return (
    <div className={`slot slot--image ${className}`} role="img" aria-label={`${label} placeholder`}>
      {label} {size && <small>{size}</small>}
    </div>
  );
}
