import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Sparkles,
  Ticket,
  UserCheck,
  Users,
} from 'lucide-react';
import { Button } from '../components/index.js';
import { useAuth } from '../hooks/useAuth.js';
import { USER_ROLES } from '../utils/constants.js';
import './HomePage.css';

const PILLARS = [
  {
    icon: Users,
    title: 'Remote Queue Access',
    description:
      'Join lines remotely and track real-time queue progress without waiting physically.',
  },
  {
    icon: CalendarClock,
    title: 'Appointment Scheduling',
    description:
      'Book available time slots with shared daily capacity and self-service check-in.',
  },
  {
    icon: Building2,
    title: 'Multi-Organization Ready',
    description:
      'Built for clinics, banks, salons, and government offices managing branches, departments, services, and staff.',
  },
];

const STEPS = [
  {
    num: '01',
    icon: Building2,
    title: 'Choose a Service',
    text: 'Browse approved organizations, branches, and departments accepting walk-ins or appointments.',
  },
  {
    num: '02',
    icon: Ticket,
    title: 'Join or Schedule',
    text: 'Receive a digital queue token immediately or reserve a time slot from shared daily capacity.',
  },
  {
    num: '03',
    icon: CheckCircle2,
    title: 'Track Live & Arrive',
    text: 'Follow real-time updates and in-app notifications so you arrive right when your turn comes.',
  },
];

const ROLES = [
  {
    icon: Users,
    title: 'Customers',
    text: 'Join queues remotely, book time slots, check in on arrival, and track live status.',
  },
  {
    icon: UserCheck,
    title: 'Staff',
    text: 'Operate a unified console with automatic priority, manual overrides, and scoped schedule control.',
  },
  {
    icon: Building2,
    title: 'Organization Admins',
    text: 'Configure branches, departments, services, staff accounts, policies, and capacity limits.',
  },
  {
    icon: ShieldCheck,
    title: 'Administrators',
    text: 'Review, approve, suspend, or reactivate organizations with platform-level oversight.',
  },
];

export function HomePage() {
  const { user, isAuthenticated } = useAuth();
  const isStaff = user?.role === USER_ROLES.STAFF;
  const isOrgAdmin = user?.role === USER_ROLES.ORGANIZATION_ADMIN;
  const isAdmin = user?.role === USER_ROLES.SUPER_ADMIN;

  return (
    <div className="container sq-home">
      <section className="sq-hero-grid">
        <div className="sq-hero">
          <span className="sq-hero__eyebrow">
            <Activity size={14} strokeWidth={2.25} aria-hidden="true" />
            Digital Queue &amp; Appointment Platform
          </span>
          <h1 className="sq-hero__title">
            Smarter Queues.{' '}
            <span className="sq-hero__title-accent">Better Service.</span>
          </h1>
          <p className="sq-hero__subtitle">
            Replace physical waiting lines with real-time digital queues, online appointment
            scheduling, and unified service delivery across organizations and branches.
          </p>
          <div className="sq-hero__actions">
            {isStaff ? (
              <Link to="/staff/queues">
                <Button variant="primary" size="lg">
                  Open My Queues
                  <ArrowRight size={16} aria-hidden="true" />
                </Button>
              </Link>
            ) : isOrgAdmin ? (
              <Link
                to={
                  user?.organization?.status === 'approved' && user?.organization?.isActive !== false
                    ? '/organization'
                    : '/organization/status'
                }
              >
                <Button variant="primary" size="lg">
                  Go to Organization
                  <ArrowRight size={16} aria-hidden="true" />
                </Button>
              </Link>
            ) : isAdmin ? (
              <Link to="/super-admin">
                <Button variant="primary" size="lg">
                  Open Administrator Console
                  <ArrowRight size={16} aria-hidden="true" />
                </Button>
              </Link>
            ) : (
              <>
                <Link to="/services">
                  <Button variant="primary" size="lg">
                    Browse Services
                    <ArrowRight size={16} aria-hidden="true" />
                  </Button>
                </Link>
                <Link to="/appointments/book">
                  <Button variant="accent" size="lg">
                    Book Appointment
                  </Button>
                </Link>
                {!isAuthenticated && (
                  <Link to="/login">
                    <Button variant="secondary" size="lg">
                      Sign In
                    </Button>
                  </Link>
                )}
              </>
            )}
          </div>
        </div>

        <aside className="card sq-preview" aria-label="Unified queue workflow preview">
          <div className="sq-preview__head">
            <div className="sq-preview__title-wrap">
              <span className="sq-live-dot" aria-hidden="true" />
              <span className="sq-preview__title">Unified Queue Flow</span>
            </div>
            <span className="sq-preview__tag">Preview</span>
          </div>

          <div className="sq-preview__serving">
            <span className="sq-preview__label">Now Serving</span>
            <div className="sq-preview__token-row">
              <strong className="sq-preview__token">APT-014</strong>
              <span className="sq-preview__pill sq-preview__pill--teal">Checked-In Appt</span>
            </div>
          </div>

          <div className="sq-preview__list">
            <div className="sq-preview__item">
              <span className="sq-preview__item-code">GEN-008</span>
              <span className="sq-preview__item-meta">Walk-in &middot; Waiting</span>
              <span className="sq-preview__pill">Next</span>
            </div>
            <div className="sq-preview__item">
              <span className="sq-preview__item-code">GEN-009</span>
              <span className="sq-preview__item-meta">Walk-in &middot; Waiting</span>
              <span className="sq-preview__pill sq-preview__pill--muted">#2</span>
            </div>
          </div>

          <div className="sq-preview__capacity">
            <div className="sq-preview__cap-row">
              <span>Shared Daily Capacity</span>
              <span className="sq-preview__cap-val">
                <Clock size={12} aria-hidden="true" />
                Live Sync
              </span>
            </div>
            <div className="sq-preview__bar" aria-hidden="true">
              <span className="sq-preview__bar-fill" />
            </div>
          </div>
        </aside>
      </section>

      <section className="sq-section" aria-label="Platform capabilities">
        <div className="sq-section__head">
          <span className="sq-section__eyebrow">
            <Sparkles size={13} aria-hidden="true" />
            Core Capabilities
          </span>
          <h2 className="sq-section__title">Everything needed to run modern waiting rooms</h2>
        </div>
        <div className="sq-pillars">
          {PILLARS.map(({ icon: Icon, title, description }) => (
            <article key={title} className="card sq-pillar-card">
              <div className="sq-pillar-card__icon" aria-hidden="true">
                <Icon size={20} strokeWidth={2} />
              </div>
              <h3 className="sq-pillar-card__title">{title}</h3>
              <p className="sq-pillar-card__text">{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="sq-section" aria-label="How SmartQ works">
        <div className="sq-section__head">
          <span className="sq-section__eyebrow">How It Works</span>
          <h2 className="sq-section__title">Three simple steps from arrival to service</h2>
        </div>
        <div className="sq-steps">
          {STEPS.map(({ num, icon: Icon, title, text }) => (
            <article key={num} className="card sq-step-card">
              <div className="sq-step-card__top">
                <span className="sq-step-card__num">{num}</span>
                <Icon size={18} color="var(--color-primary)" aria-hidden="true" />
              </div>
              <h3 className="sq-pillar-card__title">{title}</h3>
              <p className="sq-pillar-card__text">{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="sq-section" aria-label="Role-based platform benefits">
        <div className="sq-section__head">
          <span className="sq-section__eyebrow">Role-Based Workspaces</span>
          <h2 className="sq-section__title">Designed for every person in the workflow</h2>
        </div>
        <div className="sq-roles">
          {ROLES.map(({ icon: Icon, title, text }) => (
            <article key={title} className="card sq-role-card">
              <div className="sq-role-card__icon" aria-hidden="true">
                <Icon size={18} />
              </div>
              <h3 className="sq-pillar-card__title">{title}</h3>
              <p className="sq-pillar-card__text">{text}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
