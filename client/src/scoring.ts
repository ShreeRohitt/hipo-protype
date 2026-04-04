// ═══════════════════════════════════════════════════════════
// HiPo Identification System — Scoring & Classification
// ═══════════════════════════════════════════════════════════

import { Employee, Rating, Override, SystemDecision, EffectiveStatus, CompetencyKey } from './types';
import { COMPETENCIES } from './constants';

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

function getLevelBucket(level: string | undefined | null): 'EX' | 'LX' | '' {
  const normalized = String(level || '').trim().toUpperCase();
  if (normalized.includes('EX')) return 'EX';
  if (normalized.includes('LX')) return 'LX';
  return '';
}

function getHipoThresholdPct(levelBucket: 'EX' | 'LX' | ''): number {
  if (levelBucket === 'LX') return 0.6;
  return 0.5;
}

function isSameThresholdPool(
  candidate: Employee,
  target: Employee,
  levelBucket: 'EX' | 'LX' | ''
): boolean {
  if (getLevelBucket(candidate.level) !== levelBucket) return false;
  if (levelBucket === 'LX') return true;
  return candidate.tenureGroup === target.tenureGroup;
}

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

  const levelBucket = getLevelBucket(emp.level);

  // Rank only within the employee's manager team, tenure group, and level bucket.
  // LX is treated as a single pool, while EX remains tenure-banded.
  const group = employees.filter(
    e =>
      e.managerEmpId === emp.managerEmpId &&
      isSameThresholdPool(e, emp, levelBucket)
  );
  const scores = group
    .map(e => ({ id: e.empId, score: calcScore(ratingsMap[e.empId]) }))
    .filter((x): x is { id: string; score: number } => x.score !== null);

  if (scores.length === 0) return 'Pending';

  const sortedValues = scores.map(x => x.score).sort((a, b) => b - a);
  const thresholdCount = Math.max(1, Math.ceil(sortedValues.length * getHipoThresholdPct(levelBucket)));
  const cutIndex = thresholdCount - 1;
  const cutoffScore = sortedValues[cutIndex];

  const above = sortedValues.filter(s => s > cutoffScore).length;
  const atCutoff = sortedValues.filter(s => s === cutoffScore).length;
  const isTie = atCutoff > 1 && above < thresholdCount;

  if (myScore > cutoffScore) return 'HiPo';
  if (myScore === cutoffScore && isTie) return 'Tie';
  if (myScore === cutoffScore) return 'HiPo';
  return 'Developing';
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
    return mgrOverrides[empId].decision === 'HiPo' ? 'HiPo (Manager)' : 'Developing (Manager)';
  }

  // System decision
  return systemDecision(empId, employees, ratingsMap);
}

// ── Badge CSS class helper ──

export function badgeClass(decision: string): string {
  if (decision.startsWith('HiPo')) return 'bg-teal-light text-teal-dark';
  if (decision === 'Tie') return 'bg-teal-light text-teal-dark';
  if (decision.includes('Not HiPo') || decision.startsWith('Developing') || decision === 'Developing') return 'bg-gray-200 text-gray-600';
  if (decision === 'HiPo') return 'bg-teal-light text-teal-dark';
  if (decision === 'Not HiPo') return 'bg-red-light text-red-dark';
  return 'bg-gray-100 text-gray-500';
}

// ── Score ring CSS class ──

export function scoreRingClass(score: number): string {
  if (score >= 3) return 'border-teal bg-teal-light text-teal-dark';
  if (score >= 2) return 'border-amber bg-amber-light text-amber-dark';
  return 'border-border2 bg-gray-100 text-gray-500';
}

export function decisionScoreRingClass(decision: string): string {
  if (decision.startsWith('HiPo') || decision === 'Tie') {
    return 'border-[#0F6E56] bg-[#E1F5EE] text-[#085041]';
  }
  if (decision === 'Pending' || !decision) {
    return 'border-[#d0cec5] bg-[#e2e0d8] text-[#5a5955]';
  }
  return 'border-[#BA7517] bg-[#FAEEDA] text-[#854F0B]';
}

// ── Capitalize helper ──

export function capitalize(s: string = ''): string {
  return s.split(' ').map(w => w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : '').join(' ');
}

export function formatDecisionLabel(value: string = ''): string {
  return value
    .replace(/Tie/g, 'HiPo')
    .replace(/Not HiPo/g, 'Developing')
    .replace(/HiPo/g, 'Top Potential');
}

export function formatTalentBandLabel(value: string = ''): string {
  if (value === '0-3 years') return 'Early career talent (1-3 years)';
  if (value === '3+ years') return 'Experienced talent (3+ years)';
  return value;
}

export function formatLevelLabel(value: string = ''): string {
  const normalized = String(value || '').trim().replace(/\s+/g, ' ');
  return normalized ? normalized.toUpperCase() : '-';
}

export function formatLevelChip(level: string = '', designation: string = ''): string {
  const levelLabel = formatLevelLabel(level);
  const normalizedDesignation = String(designation || '').trim().toUpperCase();

  if (!normalizedDesignation) return levelLabel;

  if (/\bVP\b/.test(normalizedDesignation) && !/\bVP\b/.test(levelLabel)) {
    return `${levelLabel}. VP`;
  }

  if (/\bGM\b/.test(normalizedDesignation) && !/\bGM\b/.test(levelLabel)) {
    return `${levelLabel}. GM`;
  }

  return levelLabel;
}
