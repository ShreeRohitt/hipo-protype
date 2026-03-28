// ═══════════════════════════════════════════════════════════
// HiPo Identification System — Scoring & Classification
// ═══════════════════════════════════════════════════════════

import { Employee, Rating, Override, SystemDecision, EffectiveStatus, CompetencyKey } from './types';
import { COMPETENCIES, HIPO_THRESHOLD_PCT, WATCH_MIN_SCORE } from './constants';

// ── Calculate weighted score from a rating ──

export function calcScore(rating: Rating | undefined): number | null {
  if (!rating) return null;
  if (rating.act == null || rating.adapt == null || rating.align == null || rating.anticipate == null) {
    return null;
  }
  const raw =
    rating.act * COMPETENCIES.ACT.weight +
    rating.adapt * COMPETENCIES.ADAPT.weight +
    rating.align * COMPETENCIES.ALIGN.weight +
    rating.anticipate * COMPETENCIES.ANTICIPATE.weight;
  return Math.round(raw * 100) / 100;
}

// ── Get competency value from rating by key ──

export function getRatingValue(rating: Rating | undefined, key: CompetencyKey): number | null {
  if (!rating) return null;
  const map: Record<CompetencyKey, number | null> = {
    ACT: rating.act,
    ADAPT: rating.adapt,
    ALIGN: rating.align,
    ANTICIPATE: rating.anticipate,
  };
  return map[key];
}

// ── System decision for a single employee within their tenure group ──

export function systemDecision(
  empId: string,
  employees: Employee[],
  ratingsMap: Record<string, Rating>
): SystemDecision {
  const emp = employees.find(e => e.empId === empId);
  if (!emp) return 'Pending';

  const myRating = ratingsMap[empId];
  const myScore = calcScore(myRating);
  if (myScore === null) return 'Pending';

  // Rank only within the employee's manager team and tenure group.
  const group = employees.filter(
    e => e.managerEmpId === emp.managerEmpId && e.tenureGroup === emp.tenureGroup
  );
  const scores = group
    .map(e => ({ id: e.empId, score: calcScore(ratingsMap[e.empId]) }))
    .filter((x): x is { id: string; score: number } => x.score !== null);

  if (scores.length === 0) return 'Pending';

  const sortedValues = scores.map(x => x.score).sort((a, b) => b - a);
  const cutIndex = Math.ceil(sortedValues.length * HIPO_THRESHOLD_PCT) - 1;
  const cutoffScore = sortedValues[cutIndex];

  const above = sortedValues.filter(s => s > cutoffScore).length;
  const atCutoff = sortedValues.filter(s => s === cutoffScore).length;
  const isTie = atCutoff > 1 && above < Math.ceil(sortedValues.length * HIPO_THRESHOLD_PCT);

  if (myScore > cutoffScore) return 'HiPo';
  if (myScore === cutoffScore && isTie) return 'Tie';
  if (myScore === cutoffScore) return 'HiPo';
  return myScore >= WATCH_MIN_SCORE ? 'Watch' : 'Developing';
}

// ── Effective status after applying override hierarchy ──

export function effectiveStatus(
  empId: string,
  employees: Employee[],
  ratingsMap: Record<string, Rating>,
  mgrOverrides: Record<string, Override>,
  skipOverrides: Record<string, Override>,
  buOverrides: Record<string, Override>
): EffectiveStatus {
  // BU Head override takes highest precedence
  if (buOverrides[empId]) {
    return buOverrides[empId].decision === 'HiPo' ? 'HiPo (BU Head)' : 'Not HiPo (BU Head)';
  }

  // Skip Manager calibration
  if (skipOverrides[empId]) {
    return skipOverrides[empId].decision === 'HiPo' ? 'HiPo (Skip Mgr)' : 'Not HiPo (Skip Mgr)';
  }

  // Manager override
  if (mgrOverrides[empId]) {
    return mgrOverrides[empId].decision === 'HiPo' ? 'HiPo (Manager)' : 'Not HiPo (Manager)';
  }

  // System decision
  return systemDecision(empId, employees, ratingsMap);
}

// ── Badge CSS class helper ──

export function badgeClass(decision: string): string {
  if (decision.startsWith('HiPo')) return 'bg-teal-light text-teal-dark';
  if (decision === 'Watch') return 'bg-amber-light text-amber-dark';
  if (decision === 'Tie') return 'bg-yellow-100 text-yellow-800 border border-yellow-400';
  if (decision.includes('Not HiPo') || decision === 'Developing') return 'bg-gray-200 text-gray-600';
  if (decision === 'HiPo' || decision === 'Confirmed') return 'bg-teal-light text-teal-dark';
  if (decision === 'Not HiPo' || decision === 'Rejected') return 'bg-red-light text-red-dark';
  return 'bg-gray-100 text-gray-500';
}

// ── Score ring CSS class ──

export function scoreRingClass(score: number): string {
  if (score >= 3) return 'border-teal bg-teal-light text-teal-dark';
  if (score >= 2) return 'border-amber bg-amber-light text-amber-dark';
  return 'border-border2 bg-gray-100 text-gray-500';
}

// ── Capitalize helper ──

export function capitalize(s: string = ''): string {
  return s.split(' ').map(w => w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : '').join(' ');
}
