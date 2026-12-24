import { Link } from 'react-router-dom';
import { ArrowLeft, Compass } from 'lucide-react';
import { Button } from '../components/index.js';
import './NotFoundPage.css';

export function NotFoundPage() {
  return (
    <div className="container sq-not-found">
      <div className="card sq-not-found__card">
        <div className="sq-not-found__icon" aria-hidden="true">
          <Compass size={28} strokeWidth={1.75} />
        </div>
        <p className="sq-not-found__code">404</p>
        <h1 className="sq-not-found__title">Page not found</h1>
        <p className="sq-not-found__description">
          The page you requested does not exist or has been moved. Return to the SmartQ overview
          to continue.
        </p>
        <Link to="/">
          <Button variant="primary" size="md">
            <ArrowLeft size={16} aria-hidden="true" />
            Back to Home
          </Button>
        </Link>
      </div>
    </div>
  );
}
