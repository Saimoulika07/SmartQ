# SmartQ — Digital Queue & Appointment Management System

SmartQ is a web-based **Digital Queue and Appointment Management System** built with the MERN stack. It replaces traditional physical waiting lines with remote queue joining, online appointment scheduling, unified queue delivery, shared capacity control, and real-time updates across multi-organization workspaces.

---

## Problem Statement & Solution

**Problem:** Traditional walk-in lines at clinics, banks, salons, and government offices cause crowding, unpredictable wait times, and disconnected handling of scheduled appointments versus walk-in visitors.

**Solution:** SmartQ provides a unified platform where customers can join digital queues remotely or book time-slot appointments from the same shared daily capacity pool, while staff operate a single real-time queue console that prioritizes due, checked-in appointments fairly alongside walk-ins.

---

## Key Features Implemented

- **JWT Authentication & Session Security:** Access tokens kept in memory only, HttpOnly refresh-token cookies with rotation and revocation, password hashing with `bcryptjs`, and rate-limited auth endpoints.
- **Role-Based Access Control & Multi-Tenant Isolation:** Strict backend authorization across four roles with organization, branch, and department scoping.
- **Organization Onboarding & Approval:** Organizations register in a `pending_approval` state and must be approved by an Administrator before managing resources.
- **Organization Structure Management:** Full CRUD and activation toggles for branches, departments, services, and staff accounts (with cryptographically generated temporary passwords and forced first-login password change).
- **Digital Queue Management:** Daily queue sessions (`OPEN`, `PAUSED`, `CLOSED`), atomic sequential token generation, walk-in joining, calling, recalling, serving, completing, cancelling, no-show handling, no-show requeueing, and reopening today's closed queues.
- **Appointment Management:** Configurable working days, hours, slot durations, per-slot limits, advance/notice/cancellation/check-in/grace windows, blocked dates/slots, human-readable `APT-...` references, customer check-in, cancellation, and no-show policies.
- **Shared Daily & Atomic Slot Capacity:** Walk-ins and appointments reserve atomically from the same daily service capacity pool (`ServiceDailyCapacity`), while individual appointment slots enforce `maxAppointmentsPerSlot` (`ServiceSlotCapacity`) with rollback on failure.
- **Unified Queue Scheduler & Manual Selection:** Automatic `Call Next` prioritizes due, checked-in appointments with a walk-in starvation safeguard. Staff can also manually select eligible waiting patients; overriding automatic order requires a reason and records an audit entry.
- **Real-Time Updates (Socket.IO):** Authenticated WebSocket connections with server-controlled rooms for live queue, appointment, capacity, and dashboard updates, plus in-app notification toasts and REST resynchronization on reconnect.
- **Email Notification Infrastructure:** Configurable Nodemailer SMTP adapter, HTML/text templates, MongoDB-backed async delivery log (`EmailNotification`), exponential-backoff retries, idempotency keys, and graceful standby mode when SMTP is not configured.

---

## User Roles & Permissions

| Role | Internal Value | Capabilities |
| --- | --- | --- |
| **Customer** | `customer` | Browse approved organizations and services, join walk-in queues, book and manage appointments, check in, track live queue positions, and manage own account. |
| **Staff** | `staff` | Manage queue lifecycles (open, pause, resume, close, reopen today's queue), ticket operations, no-show requeue, manual selection/overrides, appointments, and schedules strictly within assigned branches and departments. |
| **Organization Admin** | `organization_admin` | Manage own organization's branches, departments, services, staff accounts, organization-wide appointment policies, schedules, capacity ceilings, appointments, and queues. |
| **Administrator** | `super_admin` | Platform-level console to review, approve, reject, suspend, and reactivate organizations and view platform summary counts. Does not operate queues or access customer PII via socket events. |

---

## Technology Stack

### Frontend (`client/`)
- React `19` + Vite `6`
- React Router DOM `7`
- JavaScript (ES Modules)
- Pure CSS3 (custom design tokens)
- Lucide React icons
- `socket.io-client`

### Backend (`server/`)
- Node.js `>= 20`
- Express `5`
- MongoDB Atlas + Mongoose `9`
- `socket.io`
- `jsonwebtoken` & `bcryptjs`
- `nodemailer`
- `cors` & `dotenv`

---

## System Architecture

```text
Browser (React + Vite)
   ├── REST API (HTTPS/JSON + HttpOnly Refresh Cookie) ──▶ Express 5 (/api/v1) ──▶ MongoDB Atlas (Mongoose 9)
   └── WebSocket (JWT Access Token) ──────────────────────▶ Socket.IO Server   ──▶ Server-Controlled Rooms
                                                                │
                                                    Async Email Worker (Nodemailer SMTP, standby if unconfigured)
```

---

## Project Folder Structure

```text
SmartQ/
├── client/
│   ├── public/
│   │   └── favicon.svg
│   ├── src/
│   │   ├── components/     # Alert, Button, ConfirmDialog, Input, Loading, Modal, NotificationToasts, ProtectedRoute, StatusBadge
│   │   ├── context/        # AuthContext, SocketContext
│   │   ├── hooks/          # useAuth
│   │   ├── layouts/        # MainLayout, DashboardLayout, Header, Footer
│   │   ├── pages/          # Home, Account, Auth, Organization, Queue, Appointments, Administrator
│   │   ├── routes/         # AppRoutes
│   │   ├── services/       # apiClient, authService, organizationService, queueService, appointmentService, superAdminService
│   │   ├── styles/         # global.css, variables.css
│   │   └── utils/          # constants
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── server/
│   ├── src/
│   │   ├── config/         # env, db, cors
│   │   ├── controllers/    # auth, health, organization, queue, appointment, superAdmin
│   │   ├── email/          # smtpProvider, templates
│   │   ├── middleware/     # auth, organization, validate, rateLimit, error, notFound, logger
│   │   ├── models/         # User, Organization, Branch, Department, Service, QueueSession, QueueTicket, Appointment, ServiceSchedule, ServiceDailyCapacity, ServiceSlotCapacity, RefreshToken, EmailNotification
│   │   ├── realtime/       # socket, events
│   │   ├── routes/         # auth, health, organization, queue, appointment, superAdmin
│   │   ├── scripts/        # seedSuperAdmin.js
│   │   ├── services/       # auth, health, organization, queue, appointment, capacity, emailNotification, emailVerification, superAdmin
│   │   ├── utils/          # ApiError, ApiResponse, asyncHandler, constants, cookies, date, logger, scope, security, tokens
│   │   ├── validators/     # auth, common, organization, queue, appointment, superAdmin
│   │   ├── app.js
│   │   └── server.js
│   ├── .env.example
│   └── package.json
├── .gitignore
└── README.md
```

---

## Installation & Setup

### Prerequisites
- Node.js `v20+` and `npm`
- MongoDB Atlas cluster (or local MongoDB instance)

### 1. Install Dependencies

```bash
# Backend
cd server
npm install

# Frontend
cd ../client
npm install
```

### 2. Environment Variable Configuration

Copy each `.env.example` to `.env` and fill in your local values. Never commit `.env` files or store secrets in `VITE_*` variables.

#### Backend (`server/.env`)

```bash
cp server/.env.example server/.env
```

| Variable | Description | Default |
| --- | --- | --- |
| `NODE_ENV` | Runtime environment (`development` / `production`) | `development` |
| `PORT` | HTTP server port | `5000` |
| `API_PREFIX` | Base REST API prefix | `/api/v1` |
| `REQUEST_BODY_LIMIT` | Maximum request payload size | `1mb` |
| `MONGODB_URI` | MongoDB connection string | _required_ |
| `CLIENT_URL` | Primary frontend origin | `http://localhost:5173` |
| `CORS_ORIGINS` | Comma-separated allowed CORS origins | `http://localhost:5173` |
| `JWT_ACCESS_SECRET` | Secret for signing short-lived access tokens | _required_ |
| `JWT_REFRESH_SECRET` | Separate secret for refresh tokens | _required_ |
| `JWT_ACCESS_EXPIRES_IN` | Access token lifetime | `15m` |
| `JWT_REFRESH_EXPIRES_IN` | Refresh token lifetime | `7d` |
| `REFRESH_COOKIE_NAME` | HttpOnly refresh cookie name | `smartq_refresh_token` |
| `COOKIE_SAME_SITE` | Cookie `SameSite` policy | `lax` |
| `COOKIE_SECURE` | Send cookies over HTTPS only (always `true` in production) | `false` |
| `COOKIE_DOMAIN` | Optional cookie domain | _blank_ |
| `SUPER_ADMIN_EMAIL` | Administrator seed script email | _seed only_ |
| `SUPER_ADMIN_PASSWORD` | Administrator seed script password | _seed only_ |
| `SUPER_ADMIN_NAME` | Administrator display name for seed script | `SmartQ Super Admin` |
| `SMTP_HOST` | Optional SMTP host | _blank_ |
| `SMTP_PORT` | Optional SMTP port | `587` |
| `SMTP_SECURE` | Use TLS/SSL for SMTP | `false` |
| `SMTP_USER` | Optional SMTP username | _blank_ |
| `SMTP_PASS` | Optional SMTP password | _blank_ |
| `EMAIL_FROM` | Optional sender email address | _blank_ |

#### Frontend (`client/.env`)

```bash
cp client/.env.example client/.env
```

| Variable | Description | Default |
| --- | --- | --- |
| `VITE_API_BASE_URL` | Backend REST API base URL | `http://localhost:5000/api/v1` |
| `VITE_APP_ENV` | Frontend environment label | `development` |

---

## Running the Application

### Start Backend (`server/`)

```bash
cd server
npm run dev       # Development mode (node --watch)
npm start         # Production mode
```

### Start Frontend (`client/`)

```bash
cd client
npm run dev       # Vite dev server at http://localhost:5173
```

### Production Build (`client/`)

```bash
cd client
npm run build     # Outputs static bundle to client/dist/
npm run preview   # Preview production build locally
```

### Seed the Administrator Account (`server/`)

Configure `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, and `SUPER_ADMIN_NAME` in `server/.env`, then run:

```bash
cd server
npm run seed:super-admin
```

---

## Security Considerations

- **No tokens in `localStorage`:** Access tokens are stored strictly in memory; refresh tokens use HttpOnly cookies with rotation and revocation.
- **Backend-enforced RBAC & tenant isolation:** Every operational query scopes to the authenticated user's database-backed organization, branch, and department assignments.
- **Atomic concurrency protection:** Shared daily capacity, per-slot capacity, token sequencing, and manual/automatic patient claims use atomic MongoDB updates.
- **Socket.IO isolation:** Connections require a valid JWT access token and join server-controlled rooms only; Administrator rooms receive sanitized summary events without customer PII.
- **Production error handling:** Stack traces are suppressed when `NODE_ENV=production`, and public `GET /api/v1/health` exposes only service and database connection status.

---

## Current MVP Limitations & Future Enhancements

- **Mandatory email verification** is intentionally withdrawn from the current MVP flow so new accounts can use SmartQ immediately.
- **SMTP email delivery** requires configuring `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `EMAIL_FROM`; without credentials, the email worker runs in standby mode.
- **SMS / WhatsApp / Push notifications** are not implemented in the MVP.
- **Online password reset** is not currently enabled; signed-in users can change passwords from their account settings.
- **Advanced analytics dashboards & data exports** are deferred to future enhancements.
