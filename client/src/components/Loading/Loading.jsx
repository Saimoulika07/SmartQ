import './Loading.css';

export function Loading({ label = 'Loading...', size = 'md', fullPage = false }) {
  return (
    <div
      className={`sq-loading ${fullPage ? 'sq-loading--full' : ''}`.trim()}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className={`sq-loading__spinner sq-loading__spinner--${size}`} aria-hidden="true" />
      {label && <span className="sq-loading__label">{label}</span>}
    </div>
  );
}
