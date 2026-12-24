import { useEffect } from 'react';
import { X } from 'lucide-react';
import './Modal.css';

export function Modal({ isOpen, onClose, title, subtitle, size = 'md', children }) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="sq-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sq-modal-title"
      onClick={onClose}
    >
      <div
        className={`sq-modal sq-modal--${size}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="sq-modal__header">
          <div>
            <h2 id="sq-modal-title" className="sq-modal__title">
              {title}
            </h2>
            {subtitle && <p className="sq-modal__subtitle">{subtitle}</p>}
          </div>
          <button
            type="button"
            className="sq-modal__close"
            onClick={onClose}
            aria-label="Close dialog"
          >
            <X size={18} />
          </button>
        </div>
        <div className="sq-modal__body">{children}</div>
      </div>
    </div>
  );
}
