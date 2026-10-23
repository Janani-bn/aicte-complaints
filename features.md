# AICTE Complaint Dashboard — Features Reference
### SIH Problem Statement: SIH26264

---

## What Makes This Project Unique

### 1. Two-Pass AI Overlap Detection — Not Just Rule-Based
Most systems check for duplicates using an exact ID match. Ours runs **two passes**:
- Pass 1: Exact `institution_id` match (standard)
- Pass 2: PostgreSQL `pg_trgm` trigram similarity — if two institution names are >50% similar, complaints about them are also flagged as potential overlaps

This directly solves the problem statement's innovation requirement: *"identify complaints relating to the same institution even when the complaint descriptions or case references are different."* No other team is likely doing database-level fuzzy text similarity for this.

Each overlap is badged as **🤖 AI-Detected** (purple) or **Exact Match** (blue) so officers know how the overlap was found.

### 2. Role-Scoped Data at the SQL Level — Not Just the UI
Most dashboards hide data in the frontend but the API still returns everything. In our system, the role filter is applied inside the SQL `WHERE` clause on the server. An RB Officer's API call physically cannot return PGRC cases — the query won't produce them. This is proper data isolation, not cosmetic hiding.

### 3. Escalation Notification Chain to Senior Management
When any officer escalates a case, **all active senior management and admin users automatically receive an in-app notification** with the case ID and institution name. This is fired asynchronously after the database commit so it never blocks the status update. Most systems require manual escalation emails.

### 4. Four-Tier Colour-Coded Notification System
Notifications are not generic — each type has a distinct colour in the bell dropdown:
- 🔵 **Blue** — New case assigned to you
- 🔴 **Red** — Overlap alert (multiple bureaus, coordination needed)
- 🟠 **Orange** — Case escalated (senior review required)
- 🟡 **Yellow** — SLA reminder (case due within 3 days)

This lets an officer instantly know the urgency of a notification without reading it.

### 5. Proactive Scheduled SLA Reminders via Cron Job
The dashboard *shows* overdue cases passively. Our system also **proactively pushes** a notification to the assigned officer when their case is due within 3 days — via a `node-cron` job that runs every day at 8 AM. It deduplicates automatically (won't re-send if already notified today for the same case). Officers don't need to remember to check the dashboard.

### 6. Export Respects Active Filters
On the Reports page, if you filter the Bureau report to Q1 2026, clicking **Download PDF** or **Download CSV** exports exactly that filtered view — not all-time data. The period filter flows through the API call into the SQL query and into the export. This makes reports actually useful for periodic reviews.

### 7. Institution Management Without Database Access
Admins can add and edit institutions directly from the browser. Before this, adding a new institution required running SQL commands directly against the database. The AICTE ID is locked on edit (it's an immutable identifier), but all other fields are editable.

---

## Problem Statement Summary
AICTE receives complaints and grievance cases against institutions through multiple Bureaus/Cells (RB, PGRC, etc.) simultaneously. There is no single system to:
- See all complaints for one institution in one place
- Detect when two Bureaus are handling the same institution's case
- Track case movement, status, and timelines
- Generate reports and alerts for management

This dashboard solves all of the above.

---

## Core Features

### 1. Centralized Complaint Registration & Tracking
**What it does:** Every complaint is registered with a unique Case ID (e.g. `CASE-1729084500000-AB12CD`), linked to an AICTE-registered institution, and assigned to a specific Bureau/Cell and officer. All fields from the problem statement are captured:
- Date of receipt, category, description
- Complainant name and contact
- Assigned Bureau/Cell and officer
- Priority (Low / Normal / High / Urgent)
- Last action taken, next action required
- Expected disposal date (auto-calculated from SLA_DAYS env variable)

**Tech:** PostgreSQL `complaints` table with FK to `institutions` and `users`. UUID-based unique Case ID generated in Node.js.

---

### 2. Institution Profile — Consolidated View
**What it does:** Every institution has a dedicated profile page showing:
- AICTE Permanent ID, name, region, state, type, address
- All complaints ever filed against it with full history
- 7 stat cards: Total, Pending, Under Process, Transferred, Escalated, Disposed, SLA Breached
- Active overlap alert count

**Tech:** `GET /api/complaints/institutions/:id/profile` — single SQL query with COUNT aggregates and LEFT JOIN on complaints.

---

### 3. AI-Assisted Cross-Bureau Overlap Detection ⭐ (Innovation)
**What it does:** Automatically detects when multiple Bureaus/Cells are handling complaints for the **same institution** — even when the complaint descriptions or case references are completely different.

**Two-pass detection engine:**
- **Pass 1 — Exact match:** Checks if two active complaints share the same `institution_id` but are assigned to different bureaus. Flags immediately.
- **Pass 2 — Fuzzy AI match:** Uses PostgreSQL `pg_trgm` trigram similarity to find institution records with similar names (similarity > 0.5). Catches variants like "ABC Engineering College" vs "ABC Engg. College" that would be missed by exact matching.

**When triggered:** On every new complaint registration and on every transfer to a new bureau.

**Output:** An `overlap_flags` record is created with `match_type = 'exact'` or `match_type = 'fuzzy'`. All involved officers and admins receive an in-app notification. The Overlap Alerts page shows **Exact Match** (blue badge) or **🤖 AI-Detected** (purple badge).

**Tech:** PostgreSQL `pg_trgm` extension, `similarity()` function, `overlap_flags` table, SAVEPOINT for transaction safety, Node.js `detectOverlap()` function in `complaintController.js`.

---

### 4. Real-Time Dashboard
**What it does:** A single-screen view showing the complete state of the system:
- **7 stat cards** (colour-coded): Total, Pending, Under Process, Transferred, Escalated, Disposed, SLA Breached
- **Overlap alert banner** with count and link to review
- **Bureau/Cell Workload bar chart** — active vs total cases per bureau
- **Status Distribution pie chart**
- **Recent Activity feed** — last 8 updated cases
- **SLA Breached Cases panel** — cases overdue with days-overdue count
- **Pending Case Reminders** — cases pending 15+ days without action

**Tech:** `GET /api/admin/dashboard` — 7 separate SQL aggregate queries. Recharts `BarChart` and `PieChart` on the frontend.

---

### 5. Complete Workflow & Action History
**What it does:** Every action on a case is recorded in a full chronological audit trail:
- Case created
- Status changed (with reason and remarks)
- Transferred to another Bureau (records which bureau, which officer)
- Escalated
- Remark/action note added
- Document uploaded

Each entry stores: action type, description, performing officer name + role + bureau, timestamp, remarks, attached document link.

**Status workflow (state machine):**
`Pending → Under Process → Transferred / Escalated / Disposed`
`Under Process → Transferred / Escalated / Disposed`
`Transferred → Under Process / Escalated / Disposed`
`Escalated → Under Process / Disposed`

**Tech:** `action_history` table with FK cascade delete. Activity Timeline tab in `ComplaintDetail.jsx`.

---

### 6. Search & Filters
**What it does:** Users can search and filter all cases by:
- Institution name (ILIKE search)
- AICTE Permanent ID
- Case ID
- Bureau/Cell
- Region
- Category (8 categories)
- Status
- Date range (from / to)

Role-based scoping is automatic — an RB Officer only ever sees RB cases, a Regional Officer only sees cases from their region, etc.

**Tech:** Dynamic parameterized SQL query builder in `getComplaints()`. Role extracted from JWT token and applied as automatic WHERE clause.

---

### 7. Alerts & Notifications (In-App)
**What it does:** Bell icon in the navbar shows real-time unread notifications. Four types, each colour-coded:

| Type | Colour | Trigger |
|------|--------|---------|
| Assignment | Blue | New case assigned to an officer |
| Overlap | Red | Overlap detected between two bureaus |
| Escalation | Orange | Case escalated — notifies all senior management + admins |
| SLA Reminder | Yellow | Case due within 3 days — daily cron at 8 AM |

Deduplication: SLA reminders are not re-sent if already delivered today for the same case.

**Tech:** `notifications` table. `node-cron` (`'0 8 * * *'`) for scheduled reminders. Navbar polls on every page navigation.

---

### 8. Reports & Analytics (with Export)
**What it does:** 5 report types with period filtering and export:

| Report | Columns |
|--------|---------|
| Bureau-wise | Total, Pending, Under Process, Transferred, Escalated, Disposed, SLA Breached, Disposal Rate % |
| Region-wise | Total, Pending, Disposed, SLA Breached, Disposal Rate % |
| Institution-wise | All complaints per institution with SLA count |
| Ageing Analysis | Active cases bucketed: ≤7 days / 8–30 / 31–60 / >60 days |
| Overlap Report | All flags with institution, both case IDs, both bureaus, match type, resolution status |

**Period filters:** All Time / Monthly / Quarterly / Yearly — available on all 5 report types.

**Export:** Every report can be downloaded as:
- **CSV** — opens in Excel / Google Sheets
- **PDF** — landscape, AICTE header, indigo table headers, alternating row colours

**Tech:** Server-side SQL aggregations in `reportsController.js`. `jspdf` + `jspdf-autotable` for PDF. Native Blob API for CSV. Recharts for visualisations.

---

### 9. Role-Based Access Control
**6 roles with scoped access:**

| Role | What they see | What they can do |
|------|---------------|-----------------|
| Admin | Everything | Full CRUD, user management, institution management |
| RB Officer | RB bureau cases only | Register, update, transfer, add remarks |
| PGRC Officer | PGRC bureau cases only | Register, update, transfer, add remarks |
| Bureau Officer | Their assigned bureau only | Register, update, transfer, add remarks |
| Regional Officer | Their region only | Register, update, transfer, add remarks |
| Senior Management | All cases | Read-only (no create/update/escalate) |

**Tech:** JWT tokens (24-hour expiry) with role + bureau_cell + region embedded. `requireRole()` middleware on every protected route. Automatic WHERE clause scoping in SQL.

---

### 10. Institution Management (Admin)
**What it does:** Admins can add and edit institutions directly from the browser — no SQL access needed. Fields: AICTE Permanent ID (locked on edit), name, region, state, type, address. Live search with debounce.

**Tech:** `PATCH /api/complaints/institutions/:id` (admin-only route). `InstitutionManagement.jsx` page.

---

### 11. User Management (Admin)
**What it does:** Admins can register new officers, edit roles and bureau assignments, reset passwords, and activate/deactivate accounts (with self-deactivation prevention).

**Tech:** `POST /api/auth/register`, `PATCH /api/admin/users/:id`, `PATCH /api/admin/users/:id/toggle-active`, `PATCH /api/admin/users/:id/reset-password`. `bcryptjs` for password hashing.

---

### 12. File Attachments
**What it does:** Supporting documents can be uploaded when registering a complaint or adding a remark. Files are accessible as download links in the Action History timeline.

**Allowed types:** PDF, JPG, JPEG, PNG, DOC, DOCX (max 5 MB)

**Tech:** `multer` with disk storage to `server/uploads/`. Served as static files by Express. File path stored in `action_history.document_url`.

---

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Frontend | React 18 + Vite | SPA, fast HMR in dev |
| Styling | Tailwind CSS | Utility-first, responsive design |
| Charts | Recharts | Dashboard bar and pie charts |
| PDF Export | jsPDF + jspdf-autotable | Client-side PDF generation |
| HTTP Client | Axios | API calls with JWT interceptor |
| Routing | React Router v6 | Client-side routing + protected routes |
| Backend | Node.js + Express 4 | REST API server |
| Database | PostgreSQL | Relational data, complex queries |
| Fuzzy Matching | pg_trgm (PostgreSQL extension) | AI-assisted institution name similarity |
| Auth | jsonwebtoken + bcryptjs | JWT auth, password hashing |
| File Upload | Multer | Multipart form handling |
| Scheduled Jobs | node-cron | Daily SLA reminder notifications |
| Dev Server | nodemon | Auto-restart on file changes |

---

## Database Schema (6 Tables)

| Table | Purpose |
|-------|---------|
| `users` | Officer and admin accounts with roles |
| `institutions` | AICTE-registered colleges and institutes |
| `complaints` | Core case records with full tracking fields |
| `action_history` | Immutable audit log of every action on every case |
| `overlap_flags` | Cross-bureau overlap records (exact + AI-fuzzy) |
| `notifications` | In-app notification inbox per user |

---

## Key API Endpoints

| Method | Endpoint | What it does |
|--------|----------|-------------|
| POST | `/api/auth/login` | Login, returns JWT |
| GET | `/api/complaints` | List cases (role-scoped, filterable) |
| POST | `/api/complaints` | Register new case + trigger overlap detection |
| PATCH | `/api/complaints/:id/status` | Update status + trigger escalation notifications |
| GET | `/api/complaints/overlap-alerts` | All overlap flags |
| GET | `/api/admin/dashboard` | All dashboard stats |
| GET | `/api/reports/bureau` | Bureau report with period filter |
| GET | `/api/reports/ageing` | Pending case age buckets |

---

## Migrations (for existing databases)

```bash
psql -U <user> -d complaint_dashboard -f server/migrations/001_ai_overlap.sql
psql -U <user> -d complaint_dashboard -f server/migrations/002_add_is_active.sql
```
