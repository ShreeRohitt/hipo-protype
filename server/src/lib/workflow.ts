import { query } from '../db/connection.js';
import type { AuthUser } from '../middleware/auth.js';
import { calcWeightedScore } from './scoring.js';

export type SystemDecision = 'HiPo' | 'Developing' | 'Tie' | 'Pending';
export type ManagerDecision = 'HiPo' | 'Not HiPo' | 'Tie' | 'Pending';
export type FinalStatus =
  | 'HiPo'
  | 'HiPo (Manager)'
  | 'Developing (Manager)'
  | 'HiPo (Skip Mgr)'
  | 'Not HiPo'
  | 'Not HiPo (Skip Mgr)'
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
  decision: 'HiPo' | 'Not HiPo';
  justification: string;
  created_at: Date;
};

type ReviewRankingRow = {
  emp_id: string;
  review_type: 'manager' | 'skip_manager' | 'bu_head';
  reviewed_manager_emp_id: string;
  by_emp_id: string;
  by_name: string | null;
  rank_position: number;
  note: string | null;
  created_at: Date;
};

type ReviewScoreRow = {
  emp_id: string;
  review_type: 'manager' | 'skip_manager' | 'bu_head';
  reviewed_manager_emp_id: string;
  by_emp_id: string;
  by_name: string | null;
  act: number | null;
  adapt: number | null;
  align: number | null;
  anticipate: number | null;
  score: string | number | null;
  created_at: Date;
  updated_at: Date;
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
  skipRankPosition: number | null;
  nextStage: 'Manager Rating' | 'Manager Decision' | 'Skip Review' | 'BU Head Review' | 'Final';
}

function toDecisionScore(rating?: RatingRow): number | null {
  if (!rating) return null;
  if (rating.score != null) return Number(rating.score);
  return calcWeightedScore(rating.act, rating.adapt, rating.align, rating.anticipate);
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

function isSameThresholdPool(emp: EmployeeRow, other: EmployeeRow, levelBucket: 'EX' | 'LX' | ''): boolean {
  if (getLevelBucket(other.level) !== levelBucket) return false;
  if (levelBucket === 'LX') return true;
  return other.tenure_group === emp.tenure_group;
}

function getSystemDecision(emp: EmployeeRow, team: EmployeeRow[], ratingsByEmpId: Map<string, RatingRow>): SystemDecision {
  const myRating = ratingsByEmpId.get(emp.emp_id);
  const myScore = toDecisionScore(myRating);
  if (myScore == null) return 'Pending';

  const levelBucket = getLevelBucket(emp.level);

  const groupScores = team
    .filter(member => isSameThresholdPool(emp, member, levelBucket))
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
  skipDecision: 'HiPo' | 'Not HiPo' | '',
  buHeadOverride: OverrideRow | undefined
): FinalStatus {
  if (buHeadOverride) {
    return buHeadOverride.decision === 'HiPo' ? 'HiPo' : 'Developing';
  }
  if (skipDecision) {
    return skipDecision === 'HiPo' ? 'HiPo (Skip Mgr)' : 'Not HiPo (Skip Mgr)';
  }
  if (managerOverride) {
    return managerOverride.decision === 'HiPo' ? 'HiPo (Manager)' : 'Developing (Manager)';
  }
  if (managerDecision === 'Tie') return 'Tie';
  if (managerDecision === 'Pending') return 'Pending';
  return systemDecision === 'HiPo' ? 'HiPo' : 'Developing';
}

function hasFullSkipCalibration(team: EmployeeRow[], reviewScoresByEmpId: Map<string, ReviewScoreRow>) {
  return team.every(member => reviewScoresByEmpId.has(member.emp_id));
}

function getSkipDecisionFromRanking(
  emp: EmployeeRow,
  team: EmployeeRow[],
  ratingsByEmpId: Map<string, RatingRow>,
  reviewScoresByEmpId: Map<string, ReviewScoreRow>
): 'HiPo' | 'Not HiPo' | '' {
  if (!hasFullSkipCalibration(team, reviewScoresByEmpId)) return '';

  const levelBucket = getLevelBucket(emp.level);
  const pool = team.filter(member => isSameThresholdPool(emp, member, levelBucket));
  if (!pool.length) return '';

  const orderedPool = [...pool].sort((a, b) => {
    const aScore = Number(reviewScoresByEmpId.get(a.emp_id)?.score ?? toDecisionScore(ratingsByEmpId.get(a.emp_id)) ?? 0);
    const bScore = Number(reviewScoresByEmpId.get(b.emp_id)?.score ?? toDecisionScore(ratingsByEmpId.get(b.emp_id)) ?? 0);
    if (bScore !== aScore) return bScore - aScore;
    return a.full_name.localeCompare(b.full_name);
  });
  const thresholdCount = Math.max(1, Math.ceil(orderedPool.length * getHipoThresholdPct(levelBucket)));
  const index = orderedPool.findIndex(member => member.emp_id === emp.emp_id);
  if (index === -1) return '';
  return index < thresholdCount ? 'HiPo' : 'Not HiPo';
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

  const [ratingsResult, overridesResult, reviewRankingsResult, reviewScoresResult] = await Promise.all([
    query<RatingRow>(`SELECT * FROM ratings WHERE emp_id = ANY($1)`, [relatedEmpIds]),
    query<OverrideRow>(`SELECT * FROM overrides WHERE emp_id = ANY($1)`, [scopedIds]),
    query<ReviewRankingRow>(`SELECT * FROM review_rankings WHERE emp_id = ANY($1) AND review_type = 'skip_manager'`, [relatedEmpIds]),
    query<ReviewScoreRow>(`SELECT * FROM review_scores WHERE emp_id = ANY($1) AND review_type = 'skip_manager'`, [relatedEmpIds]),
  ]);
  const accessUsersResult = await query<{
    emp_id: string;
    roles: string[] | string;
    manages_manager_ids: string[] | string;
  }>(`SELECT emp_id, roles, manages_manager_ids FROM access_users WHERE active = TRUE`);

  const ratingsByEmpId = new Map(ratingsResult.rows.map(row => [row.emp_id, row]));
  const overridesByKey = new Map(overridesResult.rows.map(row => [`${row.emp_id}:${row.override_type}`, row]));
  const reviewRankingsByEmpId = new Map(reviewRankingsResult.rows.map(row => [row.emp_id, row]));
  const reviewScoresByEmpId = new Map(reviewScoresResult.rows.map(row => [row.emp_id, row]));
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
    const buHeadOverride = overridesByKey.get(`${employee.emp_id}:bu_head`);
    const managerDecision = getManagerDecision(systemDecision, managerOverride);
    const skipDecision = getSkipDecisionFromRanking(employee, team, ratingsByEmpId, reviewScoresByEmpId);

    const teamDecisionReady = teamLocked;

    const skipRequired = !!managerHasSkipReviewer.get(employee.manager_emp_id || '');
    const skipReviewComplete =
      !skipRequired ||
      hasFullSkipCalibration(team, reviewScoresByEmpId);

    const reviewScore = reviewScoresByEmpId.get(employee.emp_id);
    const effectiveScore = reviewScore?.score != null ? Number(reviewScore.score) : toDecisionScore(ratingsByEmpId.get(employee.emp_id));

    let nextStage: WorkflowRecord['nextStage'] = 'Final';
    if (!teamLocked) {
      nextStage = 'Manager Rating';
    } else if (!teamDecisionReady) {
      nextStage = 'Manager Decision';
    } else if (skipRequired && !skipReviewComplete && !buHeadOverride) {
      nextStage = 'Skip Review';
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
      score: effectiveScore,
      act: reviewScore?.act ?? ratingsByEmpId.get(employee.emp_id)?.act ?? null,
      adapt: reviewScore?.adapt ?? ratingsByEmpId.get(employee.emp_id)?.adapt ?? null,
      align: reviewScore?.align ?? ratingsByEmpId.get(employee.emp_id)?.align ?? null,
      anticipate: reviewScore?.anticipate ?? ratingsByEmpId.get(employee.emp_id)?.anticipate ?? null,
      locked: !!ratingsByEmpId.get(employee.emp_id)?.locked,
      systemDecision,
      managerDecision,
      managerJustification: managerOverride?.justification || '',
      managerOverrideId: managerOverride?.id || null,
      skipDecision,
      skipJustification: '',
      skipOverrideId: null,
      buHeadDecision: (buHeadOverride?.decision as 'HiPo' | 'Not HiPo' | undefined) || '',
      buHeadJustification: buHeadOverride?.justification || '',
      buHeadOverrideId: buHeadOverride?.id || null,
      finalStatus: getFinalStatus(systemDecision, managerDecision, managerOverride, skipDecision, buHeadOverride),
      teamSize: team.length || teamWithScores.length,
      teamLocked,
      teamDecisionReady,
      skipRequired,
      skipReviewComplete,
      skipRankPosition: reviewRankingsByEmpId.get(employee.emp_id)?.rank_position || null,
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
