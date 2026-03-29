import { query } from '../db/connection.js';
import type { AuthUser } from '../middleware/auth.js';

export type SystemDecision = 'HiPo' | 'Developing' | 'Tie' | 'Pending';
export type ManagerDecision = 'HiPo' | 'Not HiPo' | 'Tie' | 'Pending';
export type FinalStatus =
  | 'HiPo'
  | 'HiPo (Manager)'
  | 'Developing (Manager)'
  | 'HiPo (Skip Mgr)'
  | 'HiPo (BU Head)'
  | 'Not HiPo'
  | 'Not HiPo (Skip Mgr)'
  | 'Not HiPo (BU Head)'
  | 'Developing'
  | 'Tie'
  | 'Pending';

type EmployeeRow = {
  emp_id: string;
  full_name: string;
  designation: string | null;
  sector: string | null;
  business_unit: string | null;
  function: string | null;
  manager_name: string | null;
  manager_emp_id: string | null;
  email: string | null;
  tenure: string | number | null;
  tenure_group: '0-3 years' | '3+ years';
  location: string | null;
  level: string | null;
};

type RatingRow = {
  emp_id: string;
  rated_by_emp_id: string;
  act: number | null;
  adapt: number | null;
  align: number | null;
  anticipate: number | null;
  score: string | number | null;
  locked: boolean;
  locked_at: Date | null;
};

type OverrideRow = {
  id: number;
  emp_id: string;
  override_type: 'manager' | 'skip_manager' | 'bu_head';
  by_emp_id: string;
  by_name: string | null;
  decision: 'HiPo' | 'Not HiPo' | 'Confirmed' | 'Rejected';
  justification: string;
  created_at: Date;
};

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
  tenureGroup: '0-3 years' | '3+ years';
  location: string;
  level: string;
  score: number | null;
  act: number | null;
  adapt: number | null;
  align: number | null;
  anticipate: number | null;
  locked: boolean;
  systemDecision: SystemDecision;
  managerDecision: ManagerDecision;
  managerJustification: string;
  managerOverrideId: number | null;
  skipDecision: 'HiPo' | 'Not HiPo' | '';
  skipJustification: string;
  skipOverrideId: number | null;
  buHeadDecision: 'HiPo' | 'Not HiPo' | '';
  buHeadJustification: string;
  buHeadOverrideId: number | null;
  finalStatus: FinalStatus;
  teamSize: number;
  teamLocked: boolean;
  teamDecisionReady: boolean;
  skipRequired: boolean;
  skipReviewComplete: boolean;
  nextStage: 'Manager Rating' | 'Manager Decision' | 'Skip Review' | 'BU Head Review' | 'Final';
}

function calcScore(rating?: RatingRow): number | null {
  if (!rating) return null;
  if (rating.act == null || rating.adapt == null || rating.align == null || rating.anticipate == null) {
    return null;
  }
  return rating.act * 0.2 + rating.adapt * 0.3 + rating.align * 0.3 + rating.anticipate * 0.2;
}

function toDecisionScore(rating?: RatingRow): number | null {
  if (!rating) return null;
  if (rating.score != null) return Number(rating.score);
  return calcScore(rating);
}

function getLevelBucket(level: string | null | undefined): 'EX' | 'LX' | '' {
  const normalized = String(level || '').trim().toUpperCase();
  if (normalized.includes('EX')) return 'EX';
  if (normalized.includes('LX')) return 'LX';
  return '';
}

function getHipoThresholdPct(levelBucket: 'EX' | 'LX' | ''): number {
  if (levelBucket === 'LX') return 0.6;
  return 0.5;
}

function getSystemDecision(emp: EmployeeRow, team: EmployeeRow[], ratingsByEmpId: Map<string, RatingRow>): SystemDecision {
  const myRating = ratingsByEmpId.get(emp.emp_id);
  const myScore = toDecisionScore(myRating);
  if (myScore == null) return 'Pending';
  if (emp.tenure_group === '0-3 years') {
    return 'Developing';
  }

  const levelBucket = getLevelBucket(emp.level);

  const groupScores = team
    .filter(member => member.tenure_group !== '0-3 years' && getLevelBucket(member.level) === levelBucket)
    .map(member => toDecisionScore(ratingsByEmpId.get(member.emp_id)))
    .filter((score): score is number => score != null)
    .sort((a, b) => b - a);

  if (groupScores.length === 0) return 'Pending';

  const thresholdCount = Math.max(1, Math.ceil(groupScores.length * getHipoThresholdPct(levelBucket)));
  const cutIndex = thresholdCount - 1;
  const cutoffScore = groupScores[Math.max(cutIndex, 0)];
  const above = groupScores.filter(score => score > cutoffScore).length;
  const atCutoff = groupScores.filter(score => score === cutoffScore).length;
  const isTie = atCutoff > 1 && above < thresholdCount;

  if (myScore > cutoffScore) return 'HiPo';
  if (myScore === cutoffScore && isTie) return 'Tie';
  if (myScore === cutoffScore) return 'HiPo';
  return 'Developing';
}

function getManagerDecision(
  systemDecision: SystemDecision,
  managerOverride?: OverrideRow
): ManagerDecision {
  if (managerOverride) {
    return managerOverride.decision === 'HiPo' ? 'HiPo' : 'Not HiPo';
  }
  if (systemDecision === 'Pending') return 'Pending';
  if (systemDecision === 'Tie') return 'Tie';
  return systemDecision === 'HiPo' ? 'HiPo' : 'Not HiPo';
}

function getFinalStatus(
  systemDecision: SystemDecision,
  managerDecision: ManagerDecision,
  managerOverride: OverrideRow | undefined,
  skipOverride: OverrideRow | undefined,
  buHeadOverride: OverrideRow | undefined
): FinalStatus {
  if (buHeadOverride) {
    return buHeadOverride.decision === 'HiPo' ? 'HiPo (BU Head)' : 'Not HiPo (BU Head)';
  }
  if (skipOverride) {
    return skipOverride.decision === 'HiPo' ? 'HiPo (Skip Mgr)' : 'Not HiPo (Skip Mgr)';
  }
  if (managerOverride) {
    return managerOverride.decision === 'HiPo' ? 'HiPo (Manager)' : 'Developing (Manager)';
  }
  if (managerDecision === 'Tie') return 'Tie';
  if (managerDecision === 'Pending') return 'Pending';
  return systemDecision === 'HiPo' ? 'HiPo' : 'Developing';
}

export async function buildWorkflowRecords(scopedIds: string[]): Promise<WorkflowRecord[]> {
  if (!scopedIds.length) return [];

  const visibleEmployeesResult = await query<EmployeeRow>(
    `SELECT * FROM employees WHERE emp_id = ANY($1) ORDER BY full_name`,
    [scopedIds]
  );
  const visibleEmployees = visibleEmployeesResult.rows;

  if (!visibleEmployees.length) return [];

  const managerIds = [...new Set(visibleEmployees.map(emp => emp.manager_emp_id).filter(Boolean))];
  const relatedEmployeesResult = managerIds.length
    ? await query<EmployeeRow>(
        `SELECT * FROM employees WHERE manager_emp_id = ANY($1) OR emp_id = ANY($2)`,
        [managerIds, scopedIds]
      )
    : visibleEmployeesResult;

  const relatedEmployees = relatedEmployeesResult.rows;
  const relatedEmpIds = [...new Set(relatedEmployees.map(emp => emp.emp_id))];

  const [ratingsResult, overridesResult] = await Promise.all([
    query<RatingRow>(`SELECT * FROM ratings WHERE emp_id = ANY($1)`, [relatedEmpIds]),
    query<OverrideRow>(`SELECT * FROM overrides WHERE emp_id = ANY($1)`, [scopedIds]),
  ]);
  const accessUsersResult = await query<{
    emp_id: string;
    roles: string[] | string;
    manages_manager_ids: string[] | string;
  }>(`SELECT emp_id, roles, manages_manager_ids FROM access_users WHERE active = TRUE`);

  const ratingsByEmpId = new Map(ratingsResult.rows.map(row => [row.emp_id, row]));
  const overridesByKey = new Map(overridesResult.rows.map(row => [`${row.emp_id}:${row.override_type}`, row]));
  const teamByManagerEmpId = new Map<string, EmployeeRow[]>();
  const managerHasSkipReviewer = new Map<string, boolean>();

  const parsePgArray = (value: unknown): string[] => {
    if (Array.isArray(value)) return value.map(item => String(item).trim()).filter(Boolean);
    if (typeof value === 'string') {
      return value.replace(/^{|}$/g, '').replace(/"/g, '').split(',').map(item => item.trim()).filter(Boolean);
    }
    return [];
  };

  for (const user of accessUsersResult.rows) {
    const roles = parsePgArray(user.roles);
    const managesManagerIds = parsePgArray(user.manages_manager_ids);
    if (!roles.includes('Skip_Manager')) continue;
    for (const managerId of managesManagerIds) {
      if (!managerId) continue;
      managerHasSkipReviewer.set(managerId, true);
    }
  }

  for (const employee of relatedEmployees) {
    const key = employee.manager_emp_id || '';
    const existing = teamByManagerEmpId.get(key) || [];
    existing.push(employee);
    teamByManagerEmpId.set(key, existing);
  }

  return visibleEmployees.map((employee) => {
    const team = teamByManagerEmpId.get(employee.manager_emp_id || '') || [employee];
    const teamWithScores = team.filter(member => toDecisionScore(ratingsByEmpId.get(member.emp_id)) != null);
    const teamLocked = team.every(member => ratingsByEmpId.get(member.emp_id)?.locked);

    const systemDecision = getSystemDecision(employee, team, ratingsByEmpId);
    const managerOverride = overridesByKey.get(`${employee.emp_id}:manager`);
    const skipOverride = overridesByKey.get(`${employee.emp_id}:skip_manager`);
    const buHeadOverride = overridesByKey.get(`${employee.emp_id}:bu_head`);
    const managerDecision = getManagerDecision(systemDecision, managerOverride);

    const teamDecisionReady =
      teamLocked &&
      team.every(member => getManagerDecision(
        getSystemDecision(member, team, ratingsByEmpId),
        overridesByKey.get(`${member.emp_id}:manager`)
      ) !== 'Tie');

    const skipRequired = !!managerHasSkipReviewer.get(employee.manager_emp_id || '');
    const skipReviewComplete =
      !skipRequired ||
      team.some(member => overridesByKey.has(`${member.emp_id}:skip_manager`));

    let nextStage: WorkflowRecord['nextStage'] = 'Final';
    if (!teamLocked) {
      nextStage = 'Manager Rating';
    } else if (!teamDecisionReady) {
      nextStage = 'Manager Decision';
    } else if (!buHeadOverride) {
      nextStage = 'BU Head Review';
    }

    return {
      empId: employee.emp_id,
      name: employee.full_name,
      designation: employee.designation || '',
      sector: employee.sector || '',
      businessUnit: employee.business_unit || '',
      function: employee.function || '',
      managerName: employee.manager_name || '',
      managerEmpId: employee.manager_emp_id || '',
      email: employee.email || '',
      tenure: Number(employee.tenure || 0),
      tenureGroup: employee.tenure_group,
      location: employee.location || '',
      level: employee.level || '',
      score: toDecisionScore(ratingsByEmpId.get(employee.emp_id)),
      act: ratingsByEmpId.get(employee.emp_id)?.act ?? null,
      adapt: ratingsByEmpId.get(employee.emp_id)?.adapt ?? null,
      align: ratingsByEmpId.get(employee.emp_id)?.align ?? null,
      anticipate: ratingsByEmpId.get(employee.emp_id)?.anticipate ?? null,
      locked: !!ratingsByEmpId.get(employee.emp_id)?.locked,
      systemDecision,
      managerDecision,
      managerJustification: managerOverride?.justification || '',
      managerOverrideId: managerOverride?.id || null,
      skipDecision: (skipOverride?.decision as 'HiPo' | 'Not HiPo' | undefined) || '',
      skipJustification: skipOverride?.justification || '',
      skipOverrideId: skipOverride?.id || null,
      buHeadDecision: (buHeadOverride?.decision as 'HiPo' | 'Not HiPo' | undefined) || '',
      buHeadJustification: buHeadOverride?.justification || '',
      buHeadOverrideId: buHeadOverride?.id || null,
      finalStatus: getFinalStatus(systemDecision, managerDecision, managerOverride, skipOverride, buHeadOverride),
      teamSize: team.length || teamWithScores.length,
      teamLocked,
      teamDecisionReady,
      skipRequired,
      skipReviewComplete,
      nextStage,
    };
  });
}

export async function getWorkflowRecordMap(scopedIds: string[]) {
  const records = await buildWorkflowRecords(scopedIds);
  return new Map(records.map(record => [record.empId, record]));
}

export async function getWorkflowRecordForEmployee(
  user: AuthUser,
  empId: string,
  getScopedEmpIds: (user: AuthUser) => Promise<string[]>
) {
  const scopedIds = await getScopedEmpIds(user);
  if (!scopedIds.includes(empId)) return null;
  const records = await buildWorkflowRecords(scopedIds);
  return records.find(record => record.empId === empId) || null;
}
