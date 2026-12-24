import { Outlet } from 'react-router-dom';
import { Header } from './Header.jsx';
import { Footer } from './Footer.jsx';
import { NotificationToasts } from '../components/NotificationToasts/NotificationToasts.jsx';
import './MainLayout.css';

export function MainLayout() {
  return (
    <div className="sq-shell">
      <Header />
      <main className="sq-main">
        <Outlet />
      </main>
      <Footer />
      <NotificationToasts />
    </div>
  );
}
