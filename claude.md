# HiPo Identification System — Project Spec

## What this is
A role-based web app for Bajaj Auto to identify High Potential (HiPo) 
employees using the 4A Leadership Competency Framework.
Built for internal HR use. Runs on company intranet.

## Tech Stack
- Frontend: React 18 + Vite + TypeScript
- Styling: Tailwind CSS
- State: Zustand
- Backend: Node.js + Express
- Database: PostgreSQL
- Email: Nodemailer (company SMTP)
- Excel parsing: SheetJS (xlsx)
- Auth: Email OTP (6-digit, 5 min expiry, JWT session)

## Project Structure
hipo-system/
├── client/                  # React frontend
│   ├── src/
│   │   ├── components/
│   │   │   ├── Login.tsx        # 3-step: upload → email → OTP
│   │   │   ├── Sidebar.tsx      # Role-based nav with badge counts
│   │   │   ├── EmpBlock.tsx     # Collapsible employee rating card
│   │   │   └── Badge.tsx        # Status badge component
│   │   ├── pages/
│   │   │   ├── RatingPage.tsx       # Manager rates direct reports
│   │   │   ├── ResultsPage.tsx      # Manager sees own team results
│   │   │   ├── SkipPage.tsx         # Skip manager confirms/rejects
│   │   │   ├── BuHeadPage.tsx       # BU Head override table
│   │   │   ├── Dashboard.tsx        # Stats and charts
│   │   │   ├── CentralSheet.tsx     # Full table + CSV export
│   │   │   ├── OverrideLog.tsx      # Audit trail
│   │   │   └── BarsReference.tsx    # BARS scale reference
│   │   ├── store.ts             # Zustand global state
│   │   ├── scoring.ts           # All scoring logic
│   │   ├── types.ts             # TypeScript interfaces
│   │   └── constants.ts         # Competencies, BARS anchors
├── server/                  # Node.js backend
│   ├── routes/
│   │   ├── auth.ts          # OTP send + verify
│   │   ├── employees.ts     # GET employees (scoped by role)
│   │   ├── ratings.ts       # GET + POST ratings
│   │   ├── overrides.ts     # GET + POST overrides
│   │   ├── audit.ts         # GET audit log
│   │   └── admin.ts         # Excel upload, user management
│   ├── db/
│   │   ├── schema.sql       # All table definitions
│   │   └── connection.ts    # PostgreSQL pool
│   ├── middleware/
│   │   └── auth.ts          # JWT verification middleware
│   └── index.ts             # Express app entry point
├── .env.example             # All required env variables
├── docker-compose.yml       # PostgreSQL + app containers
├── CLAUDE.md                # This file
└── README.md                # Setup instructions

---

## Database Schema

### employees
- id (PK)
- emp_id (unique string)
- full_name
- designation
- sector
- business_unit
- function
- manager_name
- manager_emp_id (FK → employees.emp_id)
- email
- tenure (decimal, years)
- tenure_group (enum: '0-3 years', '3+ years')
- location
- level
- created_at

### access_users
- id (PK)
- emp_id (unique)
- name
- email (unique)
- roles (text array: Manager, Skip_Manager, BU_Head, BUHR)
- business_unit
- sector
- manages_manager_ids (text array of emp_ids)
- active (boolean)

### ratings
- id (PK)
- emp_id (FK → employees.emp_id)
- rated_by_emp_id (FK → access_users.emp_id)
- act (int 1-4)
- adapt (int 1-4)
- align (int 1-4)
- anticipate (int 1-4)
- score (decimal, computed)
- locked (boolean, default false)
- locked_at (timestamp)
- is_emerging_talent (boolean, default false)
- created_at
- updated_at

### overrides
- id (PK)
- emp_id (FK → employees.emp_id)
- override_type (enum: manager, skip_manager, bu_head)
- by_emp_id (FK → access_users.emp_id)
- decision (enum: HiPo, Not HiPo, Confirmed, Rejected)
- justification (text, mandatory)
- created_at

### otp_sessions
- id (PK)
- email
- otp_hash (bcrypt hashed)
- expires_at (timestamp)
- used (boolean)

### jwt_sessions
- id (PK)
- emp_id
- token_hash
- expires_at
- created_at

### audit_log
- id (PK)
- action (text)
- by_emp_id
- target_emp_id
- detail (text)
- created_at

---

## Core Business Logic

### Scoring (implement in scoring.ts)
Weights: ACT=20%, ADAPT=30%, ALIGN=30%, ANTICIPATE=20%
score = (act*0.20) + (adapt*0.30) + (align*0.30) + (anticipate*0.20)

### HiPo Classification
- Run separately per tenure group (0-3 years) and (3+ years)
- Sort scored employees descending by score
- Top 15-20% = HiPo (use 20% as default threshold, configurable)
- If multiple employees tie exactly at the cutoff boundary = "Tie"
  (manager must manually resolve ties)
- Score >= 2.5 but outside top 20% = Watch
- Score < 2.5 = Developing
- Not all 4 competencies rated = Pending

### Emerging Talent
- Manager can flag employees with tenure <= 3 years as Emerging Talent
- Hard cap: maximum 2 Emerging Talent nominations per manager
- Emerging Talent are listed separately from the main HiPo list
- They bypass the % threshold — direct nomination

### Override Hierarchy (later always wins)
System decision
  → Manager override (with justification)
    → Skip Manager confirm/reject (mandatory for HiPo/Tie)
      → BU Head override (with justification, final)

### Effective Status logic
function effStatus(empId):
  if buOverride exists → return buOverride.decision
  if skipConfirmation.decision === Rejected → return Not HiPo (Skip Mgr)
  if managerOverride exists → return managerOverride.decision
  return systemDecision

---

## Roles & Access

### Manager
- Sees only their direct reports (matched by manager_emp_id)
- Can rate all 4 competencies per employee
- Can lock ratings (irreversible)
- Can override system decision after locking (with justification)
- Can nominate max 2 Emerging Talent (tenure <= 3 yrs only)
- Pages: Rate Employees, My Results, BARS Reference

### Skip_Manager
- Sees all employees under managers in their manages_manager_ids list
- Reviews HiPo and Tie employees only
- Can Confirm or Reject each with justification (mandatory on reject)
- Pages: Skip Review, Dashboard, Central Sheet, Override Log, BARS Reference

### BU_Head
- Sees all employees scoped to manages_manager_ids or same business_unit
- Can override ANY employee's final decision
- Justification mandatory on every override
- Pages: Override & Finalise, Dashboard, Central Sheet, Override Log, BARS Reference

### BUHR
- Read-only access scoped to their sector/business_unit
- Can export CSV
- Pages: Dashboard, Central Sheet, Override Log, BARS Reference

---

## API Endpoints

### Auth
POST /api/auth/send-otp     { email } → sends OTP email
POST /api/auth/verify-otp   { email, otp } → returns JWT
POST /api/auth/logout        clears session

### Employees
GET /api/employees           returns employees scoped to user's role
GET /api/employees/:empId    single employee detail

### Ratings
GET  /api/ratings            all ratings in user's scope
GET  /api/ratings/:empId     single employee rating
POST /api/ratings            create/update rating
POST /api/ratings/:empId/lock  lock a rating (irreversible)

### Overrides
GET  /api/overrides          all overrides in scope
POST /api/overrides          create override (justification required)
DELETE /api/overrides/:id    remove override (manager only, before skip review)

### Audit
GET /api/audit               full audit log scoped to user

### Admin
POST /api/admin/upload-employees     upload new Test_Data.xlsx
POST /api/admin/upload-access        upload new access config xlsx
GET  /api/admin/users                list all access users
POST /api/admin/users                add/edit access user

### Export
GET /api/export/csv          download full scoped data as CSV

---

## Auth Flow
1. User enters email
2. Backend generates 6-digit OTP
3. OTP hashed with bcrypt, stored in otp_sessions with 5 min expiry
4. Raw OTP sent via Nodemailer to user's email
5. User enters OTP
6. Backend verifies hash, checks expiry
7. On success: issue JWT (8 hour expiry), store hash in jwt_sessions
8. All subsequent requests: JWT in Authorization header
9. Middleware verifies JWT, attaches user + role to req.user

---

## Environment Variables (.env)
DATABASE_URL=postgresql://user:password@localhost:5432/hipodb
JWT_SECRET=your-secret-here
JWT_EXPIRY=8h
OTP_EXPIRY_MINUTES=5
SMTP_HOST=smtp.bajajauto.com
SMTP_PORT=587
SMTP_USER=noreply@bajajauto.com
SMTP_PASS=
SMTP_FROM=HiPo System <noreply@bajajauto.com>
CLIENT_URL=https://hipo.bajajauto.com
PORT=3001
NODE_ENV=production

---

## 4A Competency Framework

### Competencies & Weights
ACT        weight: 20%   color: purple   "Delivery & Accountability"
ADAPT      weight: 30%   color: teal     "Agility & Innovation"
ALIGN      weight: 30%   color: amber    "Collaboration & Direction"
ANTICIPATE weight: 20%   color: coral    "Foresight & Strategy"

### BARS Scale (same for all 4 competencies, different anchor text)

ACT:
1 - Limited:     Struggles to meet commitments; decisions delayed; 
                 accountability needs reminders
2 - Basic:       Delivers inconsistently; decisions not always timely 
                 or data-backed
3 - Proficient:  Consistently meets quality, cost, delivery expectations; 
                 timely data-based decisions; clearly owns outcomes
4 - Exceptional: Delivers at scale; high-quality decisions under ambiguity; 
                 builds execution norms that lift team performance

ADAPT:
1 - Limited:     Struggles to adjust when priorities change; 
                 persists with failing approaches
2 - Basic:       Adjusts with guidance; solutions often surface-level
3 - Proficient:  Adjusts quickly; proposes practical improvements; 
                 learns from feedback
4 - Exceptional: Drives innovation; leads change with confidence; 
                 creates environment of continuous improvement

ALIGN:
1 - Limited:     Works in isolation; rarely collaborates; 
                 may undermine team direction
2 - Basic:       Participates when directed; keeps information in silos
3 - Proficient:  Actively collaborates cross-functionally; aligns work 
                 with team goals; models org values
4 - Exceptional: Builds coalitions; removes silos; galvanises others 
                 around shared goals; shapes culture positively

ANTICIPATE:
1 - Limited:     Rarely looks ahead; reactive; misses early warning signs
2 - Basic:       Reacts after changes occur; limited foresight
3 - Proficient:  Anticipates risks; flags issues early; 
                 acquires skills for future needs
4 - Exceptional: Strategic foresight; identifies trends others miss; 
                 prepares team for future scenarios

---

## UI Design Tokens
Primary purple:  #534AB7  (Manager role, ACT competency)
Teal:            #0F6E56  (Skip Manager role, ADAPT competency)
Amber:           #BA7517  (BUHR role, ALIGN competency)
Coral:           #993C1D  (BU Head role, ANTICIPATE competency)
Background:      #F5F4F0
Surface:         #FFFFFF
Border:          #E2E0D8
Text primary:    #1A1A18
Text muted:      #5A5955
Font:            system-ui, -apple-system, sans-serif

### Status badge colors
HiPo:            teal background
Watch:           amber background
Developing:      gray background
Tie:             yellow background (needs action)
Pending:         gray border only
Not HiPo:        red background

---

## Reference: Prototype
A working single-file prototype exists at /reference/hipo_prototype.html
The agent should study this file for:
- Exact UI layout and component structure
- All business logic (scoring, classification, overrides)
- Role-based navigation and access control
- The login flow (3 steps)
DO NOT copy the prototype directly. Use it as reference only.
Rebuild properly as a multi-file React + Node.js project.

---

## Sample Data Files
/reference/Test_Data.xlsx         — employee data for testing
/reference/hipo_access_config.xlsx — access config for testing

Use these files throughout development to verify the app works 
correctly end to end.

---

## Definition of Done
- [ ] All 4 roles can log in with real email OTP
- [ ] Manager can rate, lock, and override
- [ ] Emerging Talent nomination works with 2-cap
- [ ] Skip Manager review works for all HiPo/Tie employees
- [ ] BU Head override works with audit trail
- [ ] Dashboard shows correct stats
- [ ] Central Sheet filters and CSV export work
- [ ] All data persists in PostgreSQL across sessions
- [ ] Works on Chrome and Edge (Bajaj standard browsers)
- [ ] Tested with sample Excel files end to end
```

---