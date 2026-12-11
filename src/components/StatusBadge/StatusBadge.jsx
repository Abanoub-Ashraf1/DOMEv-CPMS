import './StatusBadge.css';

export default function StatusBadge({ status, label, size = 'md' }) {
  return (
    <span className={`badge badge--${size}`} data-status={status}>
      <span className="badge__dot" aria-hidden="true" />
      <span>{label ?? status}</span>
    </span>
  );
}
