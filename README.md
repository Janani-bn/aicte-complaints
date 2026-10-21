# AICTE Complaint Dashboard — SIH26264

An integrated dashboard for monitoring and tracking institution-related complaint/grievance cases across all AICTE Bureaus and Cells. Provides a single source of truth for complaint management with automatic cross-bureau overlap detection, SLA monitoring, and comprehensive reporting.

---

## Features

- Centralized complaint registration and tracking across all AICTE Bureaus (RB, PGRC, etc.)
- Cross-bureau overlap detection — automatically flags when multiple bureaus handle the same institution
- Real-time dashboard with charts — bureau workload, status distribution, SLA breaches
- Full status workflow — Pending → Under Process → Transferred → Escalated → Disposed
- Institution Profile page — consolidated complaint history per institution
- Complete action timeline — every status change, remark, transfer, and escalation logged
- Search and filters — by institution, AICTE ID, case ID, bureau, region, category, status, date range
- Pending case reminders — cases pending 15+ days flagged on dashboard
- Reports — Bureau-wise, Region-wise, Institution-wise, Ageing Analysis, Overlap Report
- Monthly / Quarterly performance filter on bureau reports
- Role-based access — 6 roles (Admin, RB Officer, PGRC Officer, Bureau Officer, Regional Officer, Senior Management)
- In-app notifications for assignments, overlaps, and escalations

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React.js + Tailwind CSS + Vite + Recharts |
| Backend | Node.js + Express |
| Database | PostgreSQL |
| Auth | JWT (role-based) |
| File Upload | Multer |

---

## Project Structure

```
complaint-dashboard/
├── client/          # React frontend (port 5174)
│   └── src/
│       ├── pages/   # Dashboard, ComplaintsList, ComplaintDetail, NewComplaint,
│       │            # OverlapAlerts, Reports, InstitutionProfile, Login
│       ├── components/
│       ├── context/
│       └── api/
└── server/          # Node/Express backend (port 5002)
    ├── controllers/
    ├── routes/
    ├── middleware/
    ├── schema.sql
    └── seed.js
```

---

## Setup Instructions

### Prerequisites
- Node.js v18+
- PostgreSQL

### 1. Database Setup

```bash
createdb complaint_dashboard
psql complaint_dashboard < server/schema.sql
```

### 2. Backend Setup

```bash
cd server
cp .env.example .env
```

Edit `.env` with your values:
```
PORT=5002
DB_HOST=localhost
DB_PORT=5432
DB_NAME=complaint_dashboard
DB_USER=your_postgres_username
DB_PASSWORD=your_postgres_password
JWT_SECRET=your_secret_key
SLA_DAYS=30
```

```bash
npm install
npm run dev
```

Server runs at `http://localhost:5002`

### 3. Frontend Setup

```bash
cd client
npm install
npm run dev
```

Frontend runs at `http://localhost:5174`

### 4. Create Admin User

```bash
curl -X POST http://localhost:5002/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"AICTE Admin","email":"admin@aicte.in","password":"admin123","role":"admin","bureau_cell":"Admin"}'
```

### 5. Load Sample Data (optional but recommended for demo)

```bash
cd server
node seed.js
```

This creates 5 institutions, 10 complaints across bureaus, 2 overlap flags, and 4 officer accounts.

---

## User Roles & Login

| Role | Access |
|------|--------|
| `admin` | Full access — all cases, all bureaus |
| `rb_officer` | RB bureau cases only |
| `pgrc_officer` | PGRC bureau cases only |
| `bureau_officer` | Their assigned bureau only |
| `regional_officer` | Their region only |
| `senior_management` | Read-only, full reports |

**After seeding, login credentials:**

| User | Email | Password |
|------|-------|----------|
| Admin | admin@aicte.in | admin123 |
| RB Officer | rb.officer@aicte.in | password123 |
| PGRC Officer | pgrc.officer@aicte.in | password123 |
| Bureau Officer | bureau.officer@aicte.in | password123 |
| Senior Management | senior@aicte.in | password123 |

---

## Problem Statement

**SIH26264** — Integrated Dashboard for Monitoring and Tracking Institution-Related Complaint Cases Across AICTE Bureaus/Cells  
Organization: AICTE, Ministry of Education, Government of India
