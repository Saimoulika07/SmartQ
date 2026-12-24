import { NavLink, Outlet } from 'react-router-dom';
import './DashboardLayout.css';

export function DashboardLayout({ title, subtitle, navItems = [] }) {
  return (
    <div className="container sq-dash">
      <aside className="card sq-dash__sidebar" aria-label={`${title} navigation`}>
        <div className="sq-dash__sidebar-head">
          <p className="sq-dash__eyebrow">{title}</p>
          {subtitle && <p className="sq-dash__sidebar-sub">{subtitle}</p>}
        </div>
        <nav className="sq-dash__nav">
          {navItems.map(({ to, label, icon: Icon, end = false }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `sq-dash__link ${isActive ? 'sq-dash__link--active' : ''}`.trim()
              }
            >
              {Icon && <Icon size={16} aria-hidden="true" />}
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="sq-dash__content">
        <Outlet />
      </div>
    </div>
  );
}
