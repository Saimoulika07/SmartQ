import { X } from 'lucide-react';
import { useSocket } from '../../context/SocketContext.jsx';
import './NotificationToasts.css';

export function NotificationToasts() {
  const { notifications, dismissNotification } = useSocket();

  if (!notifications || notifications.length === 0) {
    return null;
  }

  return (
    <div className="sq-toasts" aria-live="polite" aria-label="Real-time notifications">
      {notifications.map((n) => (
        <div
          key={n.id}
          className={`sq-toast sq-toast--${n.type || 'info'}`}
          role="status"
        >
          <div className="sq-toast__body">
            {n.title && <strong className="sq-toast__title">{n.title}</strong>}
            {n.message && <span className="sq-toast__message">{n.message}</span>}
          </div>
          <button
            type="button"
            className="sq-toast__close"
            onClick={() => dismissNotification(n.id)}
            aria-label="Dismiss notification"
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
