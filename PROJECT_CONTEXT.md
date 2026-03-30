# Top Potential Identification System

## Overview
The Top Potential Identification System is a role-based talent review workflow for identifying high-potential employees in a structured, auditable way.

The system supports a multi-level review flow:
- `Manager` rates direct reports on 4 competencies
- the system computes a recommendation within each manager's own team
- `Skip Manager` can review and override manager decisions
- `BU Head` can review and override the full downstream BU hierarchy
- `BUHR` has full visibility and can also act as a proxy reviewer for BU Head
- final workflow truth is visible in Central Sheet and exportable to Excel

## Current Business Logic

### 1. Rating model
Managers rate employees on 4 competencies:
- `ACT`
- `ADAPT`
- `ALIGN`
- `ANTICIPATE`

These are weighted and converted into a final score.

### 2. Top Potential selection rules
Top Potential selection is not global. It is computed inside each manager's team.

The ranking pool is defined by:
- same manager
- eligible tenure group
- same level bucket

Level-based threshold rules:
- `EX`: top `50%`
- `LX`: top `60%`

Tenure rule:
- `0-3 years` employees are not considered for Top Potential
- they are treated as `Developing`

### 3. Tie handling
If the score cutoff creates a tie:
- the manager must break the tie manually
- the tie-break is mandatory before the workflow can progress
- tie-breaks are resolved within the correct `EX` or `LX` group

### 4. Outcome categories
Visible business outcomes are intentionally simplified to:
- `Top Potential`
- `Developing`

Temporary workflow states still exist internally:
- `Tie`
- `Pending`

### 5. Review flow
The current intended workflow is:
1. Manager rates and locks the full team
2. Manager resolves any tie cases
3. Skip Manager can optionally review and override
4. BU Head can review and override
5. BUHR can view everything and also act as BU Head proxy if needed

### 6. Override rules
Manager:
- can override after full team lock
- cannot change once downstream review has started

Skip Manager:
- can review full team under mapped managers
- can keep, remove, or add Top Potential
- justification required only when changing the manager decision

BU Head:
- can confirm inherited decision or override it
- if BU Head saves with `No override`, the system records the inherited decision as an explicit BU Head decision

BUHR:
- has full dataset visibility
- can use BU Head action capability as proxy reviewer

### 7. Scope rules
Manager:
- direct reports only

Skip Manager:
- employees under mapped manager ids

BU Head:
- hierarchical scope
- includes downstream managers under mapped managers, not only direct-manager teams

BUHR:
- full dataset access

## Codebase Structure

### Client
Main client files:

- `client/src/App.tsx`
  Main app shell. Restores JWT session, renders topbar, sidebar, and page content.

- `client/src/store.ts`
  Central Zustand store. Handles:
  - user session
  - employee scope building
  - ratings
  - overrides
  - workflow record state
  - data fetches from backend

- `client/src/scoring.ts`
  Scoring and label helpers:
  - weighted score calculation
  - EX/LX threshold logic
  - tie detection
  - effective status logic
  - display terminology conversion (`HiPo` -> `Top Potential`)

- `client/src/types.ts`
  Shared frontend type model:
  - employees
  - ratings
  - overrides
  - workflow records
  - auth payloads

- `client/src/api.ts`
  Client API wrapper for auth, employees, ratings, overrides, workflow, audit, and admin uploads.

### Client pages

- `client/src/pages/RatingPage.tsx`
  Manager rating page with:
  - employee cards
  - hover-based rating guidance
  - tie-break modal
  - team lock flow

- `client/src/components/EmpBlock.tsx`
  Manager employee card for rating:
  - compact hover-number rating UI
  - score ring
  - EX/LX display
  - manager override controls

- `client/src/pages/ResultsPage.tsx`
  Manager result page:
  - score
  - EX/LX label
  - effective decision display

- `client/src/pages/SkipPage.tsx`
  Skip review page:
  - manager dropdown
  - level filter (`All`, `EX`, `LX`)
  - optional overrides
  - competency drill-down

- `client/src/pages/BuHeadPage.tsx`
  BU Head review page:
  - manager dropdown
  - level filter (`All`, `EX`, `LX`)
  - inherited-decision confirmation
  - override save/remove
  - also used by BUHR as proxy review page

- `client/src/pages/Dashboard.tsx`
  Simplified operational dashboard:
  - locked ratings
  - Top Potential count
  - EX Top Potential count
  - LX Top Potential count
  - manager progress

- `client/src/pages/CentralSheet.tsx`
  Master reporting view:
  - manager filter
  - status filter (`Top Potential`, `Developing`)
  - stage filter:
    - `Manager Level Rating Pending`
    - `Skip Level Rating Pending`
    - `BU Head Level Rating Pending`
    - `Completed`
  - Excel export only

- `client/src/pages/OverrideLog.tsx`
  Audit/override history UI

- `client/src/pages/AdminPage.tsx`
  Upload admin for employee master and access config

- `client/src/components/Sidebar.tsx`
  Role-aware navigation with pending badges

- `client/src/components/Login.tsx`
  OTP login page

### Server
Main server files:

- `server/src/index.ts`
  Express app bootstrap and route registration

- `server/src/db/connection.ts`
  PostgreSQL pool and query helper

- `server/src/db/schema.sql`
  Base schema

- `server/src/db/migration-001.sql`
  Additional schema fields used by newer logic

- `server/src/middleware/auth.ts`
  JWT auth plus role-based scope calculation

- `server/src/lib/workflow.ts`
  Core workflow engine. Builds the workflow record for each employee.

- `server/src/routes/auth.ts`
  OTP verification and JWT issuance

- `server/src/routes/employees.ts`
  Returns employee data based on current user scope

- `server/src/routes/ratings.ts`
  Save and lock rating endpoints

- `server/src/routes/overrides.ts`
  Override creation/removal rules and audit logging

- `server/src/routes/workflow.ts`
  Workflow record APIs and Excel/CSV exports

- `server/src/routes/admin.ts`
  Employee and access config upload routes

- `server/src/routes/audit.ts`
  Audit log fetch route

## Backend Workflow Logic

### `server/src/lib/workflow.ts`
This file is the core business engine.

It combines:
- employee master data
- ratings
- overrides
- access mappings

It computes:
- `systemDecision`
- `managerDecision`
- `skipDecision`
- `buHeadDecision`
- `finalStatus`
- `teamLocked`
- `teamDecisionReady`
- `skipRequired`
- `skipReviewComplete`
- `nextStage`

This is the most important file in the backend for business logic.

### `server/src/middleware/auth.ts`
This file decides who can see which employees.

Current important behavior:
- managers see direct reports
- skip managers see mapped managers' teams
- BU Heads see downstream hierarchical teams under mapped managers
- BUHR sees the full dataset

## Database Model
Core tables:
- `employees`
- `access_users`
- `ratings`
- `overrides`
- `audit_log`
- `otp_sessions`

Key business identifiers:
- `employees.emp_id`
- `employees.manager_emp_id`
- `access_users.manages_manager_ids`

## Important UI Decisions

### Terminology
Visible product terminology uses:
- `Top Potential`
- `Developing`

Internally, some code and enums still use `HiPo` values for compatibility.

### Dashboard
Dashboard is intentionally simplified and operational, not analytics-heavy.

It currently shows:
- locked ratings
- Top Potential count
- EX Top Potential count
- LX Top Potential count
- manager progress

### Central Sheet
Central Sheet is the operational reporting source of truth.

It currently supports:
- manager filter
- simplified status filter
- simplified stage filter
- Excel export only

## Current Known Behavior
- BU Head scope is hierarchical
- BUHR can act as BU Head proxy
- if BU Head saves with no override, inherited current decision is stored explicitly
- skip review is optional, not blocking
- manager tie-break is mandatory
- EX/LX is shown on rating and results pages
- EX/LX filter exists on skip and BU review pages

## Recommended Files To Read First
If someone is onboarding to the codebase, read these first:

1. `server/src/lib/workflow.ts`
2. `server/src/middleware/auth.ts`
3. `client/src/store.ts`
4. `client/src/scoring.ts`
5. `client/src/pages/RatingPage.tsx`
6. `client/src/pages/BuHeadPage.tsx`
7. `client/src/pages/CentralSheet.tsx`

## Current Branch Context
Recent major themes in the project:
- migration from `HiPo` display language to `Top Potential`
- simplified dashboard and central sheet filters
- hierarchical BU Head access
- BUHR proxy review support
- removal of unnecessary validation friction
- restoration of the original hover-based rating UI

## Presentation Summary
If presenting this as a developer:

The system is a structured talent-review workflow platform that helps organizations identify Top Potential employees using manager-led competency ratings, level-based ranking logic, and multi-stage business review. It replaces manual spreadsheets and fragmented review chains with a centralized, auditable application where each role sees only the actions relevant to them, while BUHR retains full visibility and export control.
