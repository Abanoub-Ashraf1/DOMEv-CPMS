import { useEffect, useRef } from 'react';
import './Modal.css';

export default function Modal({ open, title, children, footer, onClose, busy = false }) {
  const ref = useRef(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="modal"
      onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}
      onClick={(e) => { if (e.target === ref.current && !busy) onClose(); }}
    >
      {open && (
        <div className="modal__body">
          <h2>{title}</h2>
          <div className="modal__content">{children}</div>
          <div className="modal__footer">{footer}</div>
        </div>
      )}
    </dialog>
  );
}
