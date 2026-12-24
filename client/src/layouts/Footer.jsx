import { APP_NAME } from '../utils/constants.js';
import './MainLayout.css';

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="sq-footer">
      <div className="container sq-footer__inner">
        <p className="sq-footer__copy">
          &copy; {year} {APP_NAME}. Digital Queue &amp; Appointment Management System.
        </p>
      </div>
    </footer>
  );
}
