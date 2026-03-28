// ═══════════════════════════════════════════════════════════
// HiPo Identification System — TypeScript Type Definitions
// ═══════════════════════════════════════════════════════════

// ── Competency Framework ──

export type CompetencyKey = 'ACT' | 'ADAPT' | 'ALIGN' | 'ANTICIPATE';

export interface Competency {
  key: CompetencyKey;
  label: string;
  fullName: string;
  question: string;     // PRD question text for the rating UI
  weight: number;
  color: string;        // CSS variable name, e.g. 'var(--purple)'
  colorHex: string;     // raw hex for charts, e.g. '#534AB7'
}

export interface BarsAnchor {
  level: number;        // 1–4
  label: string;        // 'Limited' | 'Basic' | 'Proficient' | 'Exceptional'
  description: string;
}

export type BarsScale = Record<CompetencyKey, Record<1 | 2 | 3 | 4, BarsAnchor>>;

// ── Employee ──

export type TenureGroup = '0-3 years' | '3+ years';

export interface Employee {
  empId: string;
  name: string;
  designation: string;
  sector: string;
  businessUnit: string;
  function: string;
  managerName: string;
  managerEmpId: string;
  email: string;
  tenure: number;          // decimal years
  tenureGroup: TenureGroup;
  location: string;
  level: string;
}

// ── Access / Users ──

export type RoleName = 'Manager' | 'Skip_Manager' | 'BU_Head' | 'BUHR';

export interface AccessUser {
  empId: string;
  name: string;
  email: string;
  roles: RoleName[];
  businessUnit: string;
  sector: string;
  managesManagerIds: string[];   // emp_ids of managers this user oversees
  active: boolean;
}

export interface UserContext extends AccessUser {
  isManager: boolean;
  isSkip: boolean;
  isBuHead: boolean;
  isBuhr: boolean;
  primaryRole: RoleName;
  // Computed scoped employee lists
  myEmps?: Employee[];         // Manager: direct reports
  skipEmps?: Employee[];       // Skip Manager: employees under managed managers
  buEmps?: Employee[];         // BU Head: all employees in BU scope
  hrEmps?: Employee[];         // BUHR: read-only sector/BU scope
}

// ── Ratings ──

export interface Rating {
  empId: string;
  ratedByEmpId: string;
  act: number | null;          // 1–4
  adapt: number | null;
  align: number | null;
  anticipate: number | null;
  score: number | null;        // weighted score, computed
  locked: boolean;
  lockedAt: string | null;     // ISO timestamp
  isEmergingTalent: boolean;
}

// ── Overrides ──

export type OverrideType = 'manager' | 'skip_manager' | 'bu_head';

export type OverrideDecision = 'HiPo' | 'Not HiPo' | 'Confirmed' | 'Rejected';

export interface Override {
  id?: number;
  empId: string;
  overrideType: OverrideType;
  byEmpId: string;
  byName?: string;
  decision: OverrideDecision;
  justification: string;
  createdAt?: string;
}

// ── HiPo Classification ──

export type SystemDecision =
  | 'HiPo'
  | 'Watch'
  | 'Developing'
  | 'Tie'
  | 'Pending';

export type EffectiveStatus =
  | 'HiPo'
  | 'HiPo (Manager)'
  | 'HiPo (Skip Mgr)'
  | 'HiPo (BU Head)'
  | 'Not HiPo (Manager)'
  | 'Not HiPo (Skip Mgr)'
  | 'Not HiPo (BU Head)'
  | 'Watch'
  | 'Developing'
  | 'Tie'
  | 'Pending';

// ── Audit ──

export interface AuditEntry {
  id?: number;
  action: string;
  byEmpId: string;
  byName?: string;
  byRole?: string;
  targetEmpId: string;
  targetEmpName?: string;
  detail: string;
  originalDecision?: string;
  newDecision?: string;
  createdAt: string;
}

// ── Auth ──

export interface OtpSession {
  email: string;
  otpHash: string;
  expiresAt: string;
  used: boolean;
}

export interface AuthPayload {
  empId: string;
  email: string;
  name: string;
  roles: RoleName[];
  businessUnit: string;
  sector: string;
  managesManagerIds: string[];
}

export interface LoginResponse {
  token: string;
  user: AuthPayload;
}

// ── API Request / Response shapes ──

export interface SendOtpRequest {
  email: string;
}

export interface VerifyOtpRequest {
  email: string;
  otp: string;
}

export interface RatingPayload {
  empId: string;
  act: number;
  adapt: number;
  align: number;
  anticipate: number;
}

export interface OverridePayload {
  empId: string;
  overrideType: OverrideType;
  decision: OverrideDecision;
  justification: string;
}

// ── Badge styling helper ──

export type BadgeVariant =
  | 'hipo'
  | 'watch'
  | 'developing'
  | 'tie'
  | 'pending'
  | 'not-hipo'
  | 'confirmed'
  | 'rejected'
  | 'override'
  | 'manager'
  | 'skip'
  | 'buhead'
  | 'buhr';

// ── Sidebar navigation ──

export interface NavItem {
  id: string;
  icon: string;
  label: string;
  badge?: number;
  roles: RoleName[];     // which roles can see this nav item
}

// ── Dashboard stats ──

export interface ManagerStats {
  managerName: string;
  total: number;
  rated: number;
  hipos: number;
  ties: number;
  completionPct: number;
}

export interface DashboardData {
  totalEmployees: number;
  totalRated: number;
  totalHipos: number;
  totalTies: number;
  totalOverrides: number;
  managerStats: ManagerStats[];
  scoreBins: { label: string; count: number }[];
}

export type WorkflowSystemDecision = 'HiPo' | 'Watch' | 'Developing' | 'Tie' | 'Pending';
export type WorkflowManagerDecision = 'HiPo' | 'Not HiPo' | 'Tie' | 'Pending';
export type WorkflowFinalStatus =
  | 'HiPo'
  | 'HiPo (Manager)'
  | 'HiPo (Skip Mgr)'
  | 'HiPo (BU Head)'
  | 'Not HiPo'
  | 'Not HiPo (Manager)'
  | 'Not HiPo (Skip Mgr)'
  | 'Not HiPo (BU Head)'
  | 'Watch'
  | 'Developing'
  | 'Tie'
  | 'Pending';

export interface WorkflowRecord {
  empId: string;
  name: string;
  designation: string;
  sector: string;
  businessUnit: string;
  function: string;
  managerName: string;
  managerEmpId: string;
  email: string;
  tenure: number;
  tenureGroup: TenureGroup;
  location: string;
  level: string;
  score: number | null;
  act: number | null;
  adapt: number | null;
  align: number | null;
  anticipate: number | null;
  locked: boolean;
  systemDecision: WorkflowSystemDecision;
  managerDecision: WorkflowManagerDecision;
  managerJustification: string;
  managerOverrideId: number | null;
  skipDecision: 'HiPo' | 'Not HiPo' | '';
  skipJustification: string;
  skipOverrideId: number | null;
  buHeadDecision: 'HiPo' | 'Not HiPo' | '';
  buHeadJustification: string;
  buHeadOverrideId: number | null;
  finalStatus: WorkflowFinalStatus;
  teamSize: number;
  teamLocked: boolean;
  teamDecisionReady: boolean;
  skipRequired: boolean;
  skipReviewComplete: boolean;
  nextStage: 'Manager Rating' | 'Manager Decision' | 'Skip Review' | 'BU Head Review' | 'Final';
}
