import React, { useMemo, useState } from 'react';
import { useStore } from '../store';
import { calcScore, systemDecision, capitalize, formatDecisionLabel, decisionScoreRingClass } from '../scoring';
import Badge, { getStatusVariant } from '../components/Badge';

function getLevelBucket(level: string | undefined | null): 'EX' | 'LX' | '' {
  const normalized = String(level || '').trim().toUpperCase();
  if (normalized.includes('LX')) return 'LX';
  if (normalized.includes('EX')) return 'EX';
  return '';
}

export default function ResultsPage() {
  const { currentUser, ratings, workflowRecords } = useStore();
  const [levelFilter, setLevelFilter] = useState<'All' | 'EX' | 'LX'>('All');
  if (!currentUser?.isManager) return null;

  const emps = currentUser.myEmps || [];
  const filtered = useMemo(
    () => emps.filter(e => levelFilter === 'All' || getLevelBucket(e.level) === levelFilter),
    [emps, levelFilter]
  );

  const ratedCount = filtered.filter(e => calcScore(ratings[e.empId]) !== null).length;
  const exRecords = filtered.filter(e => getLevelBucket(e.level) === 'EX');
  const lxRecords = filtered.filter(e => getLevelBucket(e.level) === 'LX');
  const exTopPotentialCount = exRecords.filter(e => {
    const record = workflowRecords[e.empId];
    return record?.managerDecision === 'HiPo' || record?.managerDecision === 'Tie';
  }).length;
  const lxTopPotentialCount = lxRecords.filter(e => {
    const record = workflowRecords[e.empId];
    return record?.managerDecision === 'HiPo' || record?.managerDecision === 'Tie';
  }).length;

  const sorted = [...filtered].sort((a, b) => {
    if (levelFilter === 'All') {
      const levelOrder = (getLevelBucket(a.level) === 'EX' ? 0 : 1) - (getLevelBucket(b.level) === 'EX' ? 0 : 1);
      if (levelOrder !== 0) return levelOrder;
    }
    return (calcScore(ratings[b.empId]) || 0) - (calcScore(ratings[a.empId]) || 0);
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-4 flex-wrap">
        <div>
          <h2 className="text-[20px] font-bold">Assessment Summary</h2>
          <p className="text-[13px] text-[#8a8880] mt-[2px]">Overall team order with manager decisions and scores.</p>
        </div>
        <div>
          <label className="block text-[12px] font-medium text-[#5a5955] mb-2">Level</label>
          <select
            value={levelFilter}
            onChange={e => setLevelFilter(e.target.value as 'All' | 'EX' | 'LX')}
            className="w-[140px] px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px]"
          >
            <option value="All">All</option>
            <option value="EX">EX</option>
            <option value="LX">LX</option>
          </select>
        </div>
      </div>

      <div className="px-[14px] py-[10px] rounded-lg bg-[#FAEEDA] text-[#854F0B] text-[13px] border border-[rgba(186,117,23,0.2)] mb-[14px] flex gap-2 items-start">
        <span>⚠</span>
        <div>Final decision is subject to calibration with BU Head.</div>
      </div>

      <div className="flex items-center gap-[10px] mb-[14px] flex-wrap">
        <Badge variant="manager">{ratedCount}/{filtered.length} rated</Badge>
        {levelFilter === 'All' ? (
          <>
            <Badge variant="hipo">{exTopPotentialCount}/{exRecords.length} EX Top Potential</Badge>
            <Badge variant="hipo">{lxTopPotentialCount}/{lxRecords.length} LX Top Potential</Badge>
          </>
        ) : (
          <Badge variant="hipo">
            {levelFilter === 'EX' ? exTopPotentialCount : lxTopPotentialCount}/{filtered.length} {levelFilter} Top Potential
          </Badge>
        )}
      </div>

      {sorted.map(e => {
        const r = ratings[e.empId];
        const sc = calcScore(r);
        const record = workflowRecords[e.empId];
        const eff = record?.finalStatus || systemDecision(e.empId, filtered, ratings);
        const ov = record?.managerJustification ? { byName: currentUser.name } : null;
        const levelLabel = getLevelBucket(e.level) || (e.level || '—');

        const ringClass = sc !== null ? decisionScoreRingClass(eff) : '';

        return (
          <div key={e.empId} className="bg-white border border-[#e2e0d8] rounded-r p-[11px] pl-[14px] flex items-center gap-[10px] mb-[7px]">
            <div className="flex-1">
              <div className="font-medium flex items-center gap-2">
                <span>{capitalize(e.name)}</span>
                <span className="px-2 py-[2px] rounded-full text-[10px] font-semibold bg-[#f0eeea] text-[#5a5955]">
                  {levelLabel}
                </span>
              </div>
              <div className="text-[11px] text-[#8a8880]">
                {e.empId} · {levelLabel}
                {getLevelBucket(e.level) === 'EX' ? ` · ${e.tenureGroup}` : ''}
                {` · ${e.tenure} yrs`}
              </div>
            </div>
            {sc !== null && (
              <div className={`w-10 h-10 rounded-full flex items-center justify-center text-[12px] font-bold border-2 flex-shrink-0 ${ringClass}`}>
                {sc.toFixed(2)}
              </div>
            )}
            <div className="text-right">
              <Badge variant={getStatusVariant(eff)}>{formatDecisionLabel(eff)}</Badge>
              {ov && <div className="text-[10px] text-[#8a8880] mt-[2px]">Override by {capitalize(ov.byName || '')}</div>}
              {sc !== null && r && (
                <div className="text-[10px] text-[#8a8880] mt-[2px]">
                  ACT:{r.act} ADAPT:{r.adapt} ALIGN:{r.align} ANT:{r.anticipate}
                </div>
              )}
            </div>
          </div>
        );
      })}

      {filtered.length === 0 && (
        <div className="text-center py-12 text-[#8a8880]">
          <div className="text-[36px] mb-[10px]">📋</div>
          <p>No results available for this level filter.</p>
        </div>
      )}
    </div>
  );
}
