import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import './Alert.css';

const ICON_MAP = {
  error: AlertCircle,
  success: CheckCircle2,
  info: Info,
};

export function Alert({ variant = 'info', title, children, className = '' }) {
  const Icon = ICON_MAP[variant] || Info;
  const role = variant === 'error' ? 'alert' : 'status';

  return (
    <div className={`sq-alert-box sq-alert-box--${variant} ${className}`.trim()} role={role}>
      <Icon size={18} className="sq-alert-box__icon" aria-hidden="true" />
      <div className="sq-alert-box__content">
        {title && <strong className="sq-alert-box__title">{title}</strong>}
        <div className="sq-alert-box__body">{children}</div>
      </div>
    </div>
  );
}
