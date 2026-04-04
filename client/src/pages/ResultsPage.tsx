import React, { useMemo, useState } from 'react';
import { useStore } from '../store';
import { calcScore, systemDecision, capitalize, decisionScoreRingClass, formatTalentBandLabel, formatLevelChip, formatLevelLabel } from '../scoring';
import Badge from '../components/Badge';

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

  const assessedCount = filtered.filter(e => calcScore(ratings[e.empId]) !== null).length;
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
    const groupOrder = (employee: typeof a) => {
      const level = getLevelBucket(employee.level);
      if (level === 'EX') {
        return employee.tenureGroup === '0-3 years' ? 0 : 1;
      }
      return 2;
    };
    const order = groupOrder(a) - groupOrder(b);
    if (order !== 0) return order;
    return (calcScore(ratings[b.empId]) || 0) - (calcScore(ratings[a.empId]) || 0);
  });

  return (
    <div>
      <div className="flex items-center justify-between mb-4 gap-4 flex-wrap">
        <div>
          <h2 className="text-[20px] font-bold">Assessment Summary</h2>
          <p className="text-[13px] text-[#8a8880] mt-[2px]">Your rank order of assessment of the potentials of your team</p>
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

      {!currentUser.isBuHead && (
        <div className="px-[14px] py-[10px] rounded-lg bg-[#FAEEDA] text-[#854F0B] text-[13px] border border-[rgba(186,117,23,0.2)] mb-[14px] flex gap-2 items-start">
          <span>⚠</span>
          <div>Final decision is subject to calibration with BU Head.</div>
        </div>
      )}

      <div className="flex items-center gap-[10px] mb-[14px] flex-wrap">
        <Badge variant="manager">{assessedCount}/{filtered.length} assessed</Badge>
        {levelFilter === 'All' ? (
          <>
            <Badge variant="hipo">{exTopPotentialCount}/{exRecords.length} EX Threshold</Badge>
            <Badge variant="hipo">{lxTopPotentialCount}/{lxRecords.length} LX Threshold</Badge>
          </>
        ) : (
          <Badge variant="hipo">
            {levelFilter === 'EX' ? exTopPotentialCount : lxTopPotentialCount}/{filtered.length} {levelFilter} Threshold
          </Badge>
        )}
      </div>

      {sorted.map((employee, index) => {
        const rating = ratings[employee.empId];
        const score = calcScore(rating);
        const record = workflowRecords[employee.empId];
        const effectiveDecision = record?.finalStatus || systemDecision(employee.empId, filtered, ratings);
        const levelLabel = formatLevelLabel(employee.level || '');
        const levelChip = formatLevelChip(employee.level || '', employee.designation || '');
        const ringClass = score !== null ? decisionScoreRingClass(effectiveDecision) : '';

        return (
          <div key={employee.empId} className="bg-white border border-[#e2e0d8] rounded-r p-[11px] pl-[14px] flex items-center gap-[10px] mb-[7px]">
            <div className="w-8 text-[14px] font-semibold text-[#5a5955] flex-shrink-0">
              {index + 1}.
            </div>
            <div className="flex-1">
              <div className="font-medium flex items-center gap-2">
                <span>{capitalize(employee.name)}</span>
                <span className="px-2 py-[2px] rounded-full text-[10px] font-semibold bg-[#f0eeea] text-[#5a5955]">
                  {levelChip}
                </span>
              </div>
              <div className="text-[11px] text-[#8a8880]">
                {employee.empId} · {levelLabel}
                {getLevelBucket(employee.level) === 'EX' ? ` · ${formatTalentBandLabel(employee.tenureGroup)}` : ''}
                {` · ${employee.tenure} yrs`}
              </div>
            </div>
            {score !== null ? (
              <div className={`w-10 h-10 rounded-full flex items-center justify-center text-[12px] font-bold border-2 flex-shrink-0 ${ringClass}`}>
                {score.toFixed(2)}
              </div>
            ) : (
              <span className="text-[11px] text-[#8a8880]">Not assessed</span>
            )}
            <div className="text-right">
              {record?.managerDecision === 'Tie' && (
                <div className="text-[10px] text-[#8a8880] mt-[2px]">Tie at cutoff</div>
              )}
              {score !== null && rating && (
                <div className="text-[10px] text-[#8a8880] mt-[2px]">
                  ACT:{rating.act} ADAPT:{rating.adapt} ALIGN:{rating.align} ANT:{rating.anticipate}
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
