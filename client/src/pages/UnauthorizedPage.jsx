import { Link } from 'react-router-dom';
import { ArrowLeft, ShieldAlert } from 'lucide-react';
import { Button } from '../components/index.js';
import './UnauthorizedPage.css';

export function UnauthorizedPage() {
  return (
    <div className="container sq-unauthorized">
      <div className="card sq-unauthorized__card">
        <div className="sq-unauthorized__icon" aria-hidden="true">
          <ShieldAlert size={28} strokeWidth={1.75} />
        </div>
        <p className="sq-unauthorized__code">403</p>
        <h1 className="sq-unauthorized__title">Access Denied</h1>
        <p className="sq-unauthorized__description">
          Your account does not have permission to view this page. If you believe this is an error,
          contact your administrator.
        </p>
        <Link to="/">
          <Button variant="primary" size="md">
            <ArrowLeft size={16} aria-hidden="true" />
            Return to Overview
          </Button>
        </Link>
      </div>
    </div>
  );
}
