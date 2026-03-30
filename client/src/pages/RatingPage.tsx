import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import EmpBlock from '../components/EmpBlock';
import Badge from '../components/Badge';

function isComplete(rating: any) {
  return !!rating && rating.act != null && rating.adapt != null && rating.align != null && rating.anticipate != null;
}

function getLevelBucket(level: string | undefined | null): 'EX' | 'LX' | '' {
  const normalized = String(level || '').trim().toUpperCase();
  if (normalized.includes('LX')) return 'LX';
  if (normalized.includes('EX')) return 'EX';
  return '';
}

function getThresholdPct(levelBucket: 'EX' | 'LX' | '') {
  return levelBucket === 'LX' ? 0.6 : 0.5;
}

function getRequiredTieBreakPicks(
  records: Array<NonNullable<Record<string, any>[string]>>,
  tenureGroup: string,
  levelBucket: 'EX' | 'LX' | ''
) {
  const eligible = records.filter(record => record.tenureGroup === tenureGroup && getLevelBucket(record.level) === levelBucket);
  const allowed = eligible.length ? Math.max(1, Math.ceil(eligible.length * getThresholdPct(levelBucket))) : 0;
  const definiteSelections = eligible.filter(record => record.managerDecision === 'HiPo').length;
  return Math.max(1, allowed - definiteSelections);
}

export default function RatingPage() {
  const { currentUser, ratings, workflowRecords, lockAll, saveMgrOverride, fetchInitialData, showToast } = useStore();
  if (!currentUser?.isManager) {
    return <EmptyState message="Not available for your role." />;
  }

  const emps = currentUser.myEmps || [];
  if (!emps.length) {
    return <EmptyState message={`No direct reports found for your Emp ID (${currentUser.empId}). Check that Manager_Emp_ID values in the employee file match your Emp ID exactly.`} />;
  }

  const groups: Record<string, typeof emps> = { '0-3 years': [], '3+ years': [] };
  emps.forEach(e => groups[e.tenureGroup].push(e));

  const completedCount = emps.filter(e => isComplete(ratings[e.empId])).length;
  const lockedCount = emps.filter(e => ratings[e.empId]?.locked).length;
  const allRated = completedCount === emps.length;
  const allLocked = lockedCount === emps.length;

  const tieGroups = useMemo(() => {
    const ties = emps
      .map(emp => workflowRecords[emp.empId])
      .filter((record): record is NonNullable<typeof workflowRecords[string]> => !!record && record.managerDecision === 'Tie');
    const grouped: Record<string, typeof ties> = {};
    ties.forEach(record => {
      const levelBucket = getLevelBucket(record.level) || 'EX';
      const key = `${record.tenureGroup}__${levelBucket}`;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(record);
    });
    return Object.entries(grouped).map(([groupKey, records]) => {
      const [tenureGroup, levelBucket] = groupKey.split('__');
      const allRecords = emps
        .map(emp => workflowRecords[emp.empId])
        .filter((record): record is NonNullable<typeof workflowRecords[string]> => !!record);
      const requiredPicks = getRequiredTieBreakPicks(allRecords, tenureGroup, levelBucket as 'EX' | 'LX' | '');
      return { groupKey, tenureGroup, levelBucket, records, requiredPicks };
    });
  }, [emps, workflowRecords]);

  const thresholdWarnings = useMemo(() => {
    return (['EX', 'LX'] as const)
      .map(levelBucket => {
        const pools = (['0-3 years', '3+ years'] as const).map(tenureGroup => {
          const eligible = emps
            .map(emp => workflowRecords[emp.empId])
            .filter((record): record is NonNullable<typeof workflowRecords[string]> =>
              !!record && record.tenureGroup === tenureGroup && getLevelBucket(record.level) === levelBucket
            );
          const allowed = eligible.length ? Math.max(1, Math.ceil(eligible.length * getThresholdPct(levelBucket))) : 0;
          const selected = eligible.filter(record => record.managerDecision === 'HiPo' || record.managerDecision === 'Tie').length;
          return { tenureGroup, eligible: eligible.length, allowed, selected, overboard: allowed > 0 && selected > allowed };
        }).filter(pool => pool.eligible > 0);
        return { levelBucket, pools, overboard: pools.some(pool => pool.overboard) };
      })
      .filter(item => item.pools.length > 0);
  }, [emps, workflowRecords]);

  const [tieSelections, setTieSelections] = useState<Record<string, string[]>>({});
  const [savingTies, setSavingTies] = useState(false);
  const [showTiePopup, setShowTiePopup] = useState(false);
  const [tiePopupDismissed, setTiePopupDismissed] = useState(false);
  const [levelFilter, setLevelFilter] = useState<'All' | 'EX' | 'LX'>('All');

  useEffect(() => {
    if (!tieGroups.length) {
      setTieSelections({});
      return;
    }
    setTieSelections(current => {
      const next = { ...current };
      for (const group of tieGroups) {
        const validSelections = (next[group.groupKey] || []).filter(empId => group.records.some(record => record.empId === empId));
        if (!validSelections.length) {
          next[group.groupKey] = [];
        } else {
          next[group.groupKey] = validSelections;
        }
      }
      return next;
    });
  }, [tieGroups]);

  useEffect(() => {
    setTiePopupDismissed(false);
    setShowTiePopup(allLocked && tieGroups.length > 0);
  }, [allLocked, tieGroups.map(group => `${group.groupKey}:${group.records.map(record => record.empId).join(',')}`).join('|')]);

  const resolveTies = async () => {
    for (const group of tieGroups) {
      const picks = tieSelections[group.groupKey] || [];
      if (picks.length !== group.requiredPicks) {
        showToast(`Pick ${group.requiredPicks} Top Potential ${group.requiredPicks === 1 ? 'employee' : 'employees'} for the ${group.levelBucket} ${group.tenureGroup} tie group.`, 'warn');
        return;
      }
    }

    setSavingTies(true);
    try {
      for (const group of tieGroups) {
        const selectedEmpIds = new Set(tieSelections[group.groupKey] || []);
        for (const record of group.records) {
          const decision = selectedEmpIds.has(record.empId) ? 'HiPo' : 'Not HiPo';
          const justification = selectedEmpIds.has(record.empId)
            ? `Manager tie-break selection recorded for ${group.levelBucket} ${group.tenureGroup} after final team lock and threshold review.`
            : `Manager tie-break exclusion recorded for ${group.levelBucket} ${group.tenureGroup} after final team lock and threshold review.`;
          await saveMgrOverride(record.empId, decision, justification);
        }
      }
      await fetchInitialData();
      setTieSelections({});
      setShowTiePopup(false);
      setTiePopupDismissed(true);
      showToast('Tie-break selections saved.');
    } finally {
      setSavingTies(false);
    }
  };

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-[20px] font-bold">Rate Your Team</h2>
        <p className="text-[13px] text-[#8a8880] mt-[2px]">
          Score every employee first, then lock the whole team together in one final step.
        </p>
      </div>

      <div className="px-[14px] py-[10px] rounded-lg bg-[#EEEDFE] text-[#3C3489] text-[13px] border border-[rgba(83,74,183,0.15)] mb-[14px] flex gap-2 items-start">
        <span>i</span>
        <div>
          Hover over each rating to understand what it means, then rate all employees using the same scale. Keep EX teams within top 50% and LX teams within top 60% for Top Potential wherever possible. Once the full team is locked, ratings cannot be changed.
        </div>
      </div>

      <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-4 shadow-card mb-[14px]">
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

      {thresholdWarnings.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
          {thresholdWarnings.map(item => (
            <div
              key={item.levelBucket}
              className={`rounded-lg border p-4 ${item.overboard ? 'bg-[#FAEEDA] border-[rgba(186,117,23,0.25)] text-[#854F0B]' : 'bg-[#EAF3DE] border-[rgba(59,109,17,0.2)] text-[#3B6D11]'}`}
            >
              <div className="text-[12px] font-semibold uppercase tracking-wide mb-1">{item.levelBucket} Threshold</div>
              <div className="flex flex-col gap-1 text-[12px]">
                {item.pools.map(pool => (
                  <div key={pool.tenureGroup}>
                    <strong>{pool.tenureGroup}</strong>: {pool.selected}/{pool.allowed}
                  </div>
                ))}
              </div>
              <div className="text-[12px] mt-1">
                {item.overboard
                  ? `One or more ${item.levelBucket} pools are above the ${item.levelBucket === 'LX' ? '60%' : '50%'} threshold.`
                  : `All ${item.levelBucket} pools are within the ${item.levelBucket === 'LX' ? '60%' : '50%'} threshold.`}
              </div>
            </div>
          ))}
        </div>
      )}

      {['0-3 years', '3+ years'].map(g => {
        const list = groups[g].filter(e => levelFilter === 'All' || getLevelBucket(e.level) === levelFilter);
        if (!list.length) return null;
        return (
          <div key={g} className="mb-5">
            <div className="flex items-center gap-2 px-3 py-2 bg-[#f8f7f4] rounded-lg border border-[#e2e0d8] mb-[10px]">
              <Badge variant="manager">{g}</Badge>
              <span className="text-[12px] text-[#8a8880]">
                {list.length} employee{list.length > 1 ? 's' : ''}
              </span>
            </div>
            {list.map(e => (
              <EmpBlock key={e.empId} employee={e} pool={emps} />
            ))}
          </div>
        );
      })}

      <div className="mt-6 bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <Badge variant="manager">{completedCount}/{emps.length} fully rated</Badge>
          <Badge variant={allLocked ? 'ok' : 'pending'}>{lockedCount}/{emps.length} locked</Badge>
        </div>
        <p className="text-[12px] text-[#8a8880] mb-4">
          Use this once all employees have been rated. This is the only lock action for managers now.
        </p>
        <button
          onClick={lockAll}
          disabled={!allRated || allLocked}
          className="inline-flex items-center gap-[6px] px-[18px] py-[9px] rounded-lg text-[13px] font-medium bg-[#534AB7] text-white hover:bg-[#3C3489] disabled:bg-[#d0cec5] disabled:text-[#8a8880] disabled:cursor-not-allowed transition-all border-none cursor-pointer"
        >
          {allLocked ? 'All Ratings Locked' : 'Lock Team Ratings'}
        </button>
      </div>

      {showTiePopup && !tiePopupDismissed && (
        <div className="fixed inset-0 bg-[rgba(15,23,42,0.45)] z-[2000] flex items-center justify-center px-6">
          <div className="w-full max-w-[760px] bg-white border border-[#e2e0d8] rounded-[22px] shadow-2xl p-6">
            <h3 className="text-[18px] font-semibold mb-2">Tie-Break Warning</h3>
            <p className="text-[13px] text-[#8a8880] mb-4">
              These Top Potential picks are tied at the cutoff and may push the shortlist above threshold. You can set a pecking order now, or continue with the current shortlist.
            </p>

            <div className="flex flex-col gap-4 max-h-[55vh] overflow-y-auto pr-1">
              {tieGroups.map(group => (
                <div key={group.groupKey} className="border border-[#e2e0d8] rounded-[16px] p-4 bg-[#f8f7f4]">
                  <div className="text-[14px] font-semibold mb-3">{group.levelBucket} · {group.tenureGroup}</div>
                  <div className="text-[12px] text-[#8a8880] mb-3">
                    Choose {group.requiredPicks} {group.requiredPicks === 1 ? 'employee' : 'employees'} to keep as Top Potential.
                  </div>
                  <div className="grid gap-2">
                    {group.records.map(record => (
                      <label key={record.empId} className="flex items-center gap-3 px-3 py-3 rounded-[12px] bg-white border border-[#e2e0d8] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={(tieSelections[group.groupKey] || []).includes(record.empId)}
                          onChange={() =>
                            setTieSelections(current => {
                              const existing = current[group.groupKey] || [];
                              const selected = existing.includes(record.empId);
                              const nextValues = selected
                                ? existing.filter(empId => empId !== record.empId)
                                : existing.length < group.requiredPicks
                                  ? [...existing, record.empId]
                                  : [...existing.slice(1), record.empId];
                              return { ...current, [group.groupKey]: nextValues };
                            })
                          }
                        />
                        <div className="flex-1">
                          <div className="text-[13px] font-medium">{record.name}</div>
                          <div className="text-[11px] text-[#8a8880]">{record.empId} · Score {record.score?.toFixed(2) || '—'}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => {
                  setShowTiePopup(false);
                  setTiePopupDismissed(true);
                }}
                className="inline-flex items-center gap-[6px] px-[18px] py-[9px] rounded-lg text-[13px] font-medium bg-white text-[#5a5955] border border-[#d0cec5] hover:border-[#534AB7] hover:text-[#534AB7] transition-all cursor-pointer"
              >
                Proceed With Current Picks
              </button>
              <button
                onClick={resolveTies}
                disabled={savingTies}
                className="inline-flex items-center gap-[6px] px-[18px] py-[9px] rounded-lg text-[13px] font-medium bg-[#534AB7] text-white hover:bg-[#3C3489] disabled:opacity-50 transition-all border-none cursor-pointer"
              >
                {savingTies ? 'Saving...' : 'Save Tie-Break Picks'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="text-center py-12 text-[#8a8880]">
      <div className="text-[36px] mb-[10px]">📋</div>
      <p dangerouslySetInnerHTML={{ __html: message }} />
    </div>
  );
}
