import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import EmpBlock from '../components/EmpBlock';
import Badge from '../components/Badge';
import { calcScore, capitalize, formatLevelLabel, formatTalentBandLabel } from '../scoring';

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

function poolKey(levelBucket: 'EX' | 'LX' | '', tenureGroup: string) {
  return levelBucket === 'LX' ? 'LX' : `EX__${tenureGroup}`;
}

function poolLabel(levelBucket: 'EX' | 'LX' | '', tenureGroup: string) {
  return levelBucket === 'LX' ? 'LX' : `EX · ${formatTalentBandLabel(tenureGroup)}`;
}

function getRequiredTieBreakPicks(
  records: Array<NonNullable<Record<string, any>[string]>>,
  tenureGroup: string,
  levelBucket: 'EX' | 'LX' | ''
) {
  const eligible = records.filter(
    record =>
      getLevelBucket(record.level) === levelBucket &&
      (levelBucket === 'LX' || record.tenureGroup === tenureGroup)
  );
  const allowed = eligible.length ? Math.max(1, Math.ceil(eligible.length * getThresholdPct(levelBucket))) : 0;
  const definiteSelections = eligible.filter(record => record.managerDecision === 'HiPo').length;
  return Math.max(1, allowed - definiteSelections);
}

export default function RatingPage() {
  const { currentUser, ratings, workflowRecords, lockAll, saveMgrOverride, fetchInitialData, showToast, showRoleGuide } = useStore();
  if (!currentUser?.isManager) {
    return <EmptyState message="Not available for your role." />;
  }

  const emps = currentUser.myEmps || [];
  if (!emps.length) {
    return <EmptyState message={`No direct reports found for your Emp ID (${currentUser.empId}). Check that Manager_Emp_ID values in the employee file match your Emp ID exactly.`} />;
  }

  const ratingSections = useMemo(() => {
    const sections: { key: string; title: string; employees: typeof emps }[] = [];
    const exPools: Record<'0-3 years' | '3+ years', typeof emps> = { '0-3 years': [], '3+ years': [] };
    const lxEmployees: typeof emps = [];

    emps.forEach(emp => {
      if (getLevelBucket(emp.level) === 'LX') {
        lxEmployees.push(emp);
      } else {
        exPools[emp.tenureGroup].push(emp);
      }
    });

    (['0-3 years', '3+ years'] as const).forEach(tenureGroup => {
      if (exPools[tenureGroup].length) {
        sections.push({
          key: `EX-${tenureGroup}`,
          title: `EX · ${formatTalentBandLabel(tenureGroup)}`,
          employees: exPools[tenureGroup],
        });
      }
    });

    if (lxEmployees.length) {
      sections.push({ key: 'LX', title: 'LX', employees: lxEmployees });
    }

    return sections;
  }, [emps]);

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
      const key = poolKey(levelBucket, record.tenureGroup);
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(record);
    });

    return Object.entries(grouped).map(([groupKey, records]) => {
      const isLx = groupKey === 'LX';
      const tenureGroup = isLx ? 'All tenure bands' : groupKey.split('__')[1];
      const levelBucket = (isLx ? 'LX' : 'EX') as 'EX' | 'LX' | '';
      const allRecords = emps
        .map(emp => workflowRecords[emp.empId])
        .filter((record): record is NonNullable<typeof workflowRecords[string]> => !!record);
      const requiredPicks = getRequiredTieBreakPicks(allRecords, tenureGroup, levelBucket);
      return { groupKey, tenureGroup, levelBucket, records, requiredPicks };
    });
  }, [emps, workflowRecords]);

  const thresholdWarnings = useMemo(() => {
    return (['EX', 'LX'] as const)
      .map(levelBucket => {
        const sourcePools = levelBucket === 'LX' ? ['All tenure bands'] : ['0-3 years', '3+ years'];
        const pools = sourcePools
          .map(tenureGroup => {
            const eligible = emps
              .map(emp => workflowRecords[emp.empId])
              .filter((record): record is NonNullable<typeof workflowRecords[string]> =>
                !!record &&
                getLevelBucket(record.level) === levelBucket &&
                (levelBucket === 'LX' || record.tenureGroup === tenureGroup)
              );
            const allowed = eligible.length ? Math.max(1, Math.ceil(eligible.length * getThresholdPct(levelBucket))) : 0;
            const selected = eligible.filter(record => record.managerDecision === 'HiPo' || record.managerDecision === 'Tie').length;
            return { tenureGroup, eligible: eligible.length, allowed, selected, overboard: allowed > 0 && selected > allowed };
          })
          .filter(pool => pool.eligible > 0);
        return { levelBucket, pools, overboard: pools.some(pool => pool.overboard) };
      })
      .filter(item => item.pools.length > 0);
  }, [emps, workflowRecords]);

  const [tieSelections, setTieSelections] = useState<Record<string, string[]>>({});
  const [savingTies, setSavingTies] = useState(false);
  const [showTiePopup, setShowTiePopup] = useState(false);
  const [tiePopupDismissed, setTiePopupDismissed] = useState(false);
  const [levelFilter, setLevelFilter] = useState<'All' | 'EX' | 'LX'>('All');
  const [showLockReview, setShowLockReview] = useState(false);
  const [lockingAll, setLockingAll] = useState(false);
  const tieSignature = useMemo(
    () => tieGroups.map(group => `${group.groupKey}:${group.records.map(record => record.empId).sort().join(',')}`).join('|'),
    [tieGroups]
  );
  const dismissedTieKey = currentUser ? `tie-popup-dismissed:${currentUser.empId}` : '';

  useEffect(() => {
    if (!tieGroups.length) {
      setTieSelections({});
      return;
    }
    setTieSelections(current => {
      const next = { ...current };
      for (const group of tieGroups) {
        const validSelections = (next[group.groupKey] || []).filter(empId => group.records.some(record => record.empId === empId));
        next[group.groupKey] = validSelections.length ? validSelections : [];
      }
      return next;
    });
  }, [tieGroups]);

  useEffect(() => {
    if (showRoleGuide) {
      setShowTiePopup(false);
      return;
    }

    if (!allLocked || !tieGroups.length) {
      setTiePopupDismissed(false);
      setShowTiePopup(false);
      if (dismissedTieKey) sessionStorage.removeItem(dismissedTieKey);
      return;
    }

    const dismissedSignature = dismissedTieKey ? sessionStorage.getItem(dismissedTieKey) : '';
    const isDismissedForCurrentState = dismissedSignature === tieSignature;
    setTiePopupDismissed(isDismissedForCurrentState);
    setShowTiePopup(!isDismissedForCurrentState);
  }, [allLocked, tieGroups.length, tieSignature, dismissedTieKey, showRoleGuide]);

  const resolveTies = async () => {
    for (const group of tieGroups) {
      const picks = tieSelections[group.groupKey] || [];
      if (picks.length !== group.requiredPicks) {
        showToast(`Pick ${group.requiredPicks} Top Potential ${group.requiredPicks === 1 ? 'employee' : 'employees'} for ${poolLabel(group.levelBucket, group.tenureGroup)}.`, 'warn');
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
            ? `Manager tie-break selection recorded for ${poolLabel(group.levelBucket, group.tenureGroup)} after final team lock and threshold review.`
            : `Manager tie-break exclusion recorded for ${poolLabel(group.levelBucket, group.tenureGroup)} after final team lock and threshold review.`;
          await saveMgrOverride(record.empId, decision, justification);
        }
      }
      await fetchInitialData();
      setTieSelections({});
      setShowTiePopup(false);
      setTiePopupDismissed(true);
      if (dismissedTieKey) sessionStorage.removeItem(dismissedTieKey);
      showToast('Tie-break selections saved.');
    } finally {
      setSavingTies(false);
    }
  };

  const reviewRows = useMemo(
    () =>
      [...emps].sort((a, b) => {
        const levelOrder = (getLevelBucket(a.level) === 'EX' ? 0 : 1) - (getLevelBucket(b.level) === 'EX' ? 0 : 1);
        if (levelOrder !== 0) return levelOrder;
        return (calcScore(ratings[b.empId]) || 0) - (calcScore(ratings[a.empId]) || 0);
      }),
    [emps, ratings]
  );

  const openLockReview = () => {
    if (!allRated) {
      showToast(`Assess all employees before locking. ${emps.length - completedCount} employee(s) still incomplete.`, 'warn');
      return;
    }
    if (allLocked) {
      showToast('All team assessments are already locked.');
      return;
    }
    setShowLockReview(true);
  };

  const confirmLockAll = async () => {
    setLockingAll(true);
    try {
      await lockAll();
      setShowLockReview(false);
    } finally {
      setLockingAll(false);
    }
  };

  return (
    <div>
      <div className="mb-4">
        <h2 className="text-[20px] font-bold">Assess Your Team</h2>
        <p className="text-[13px] text-[#8a8880] mt-[2px]">
          Assess every employee first, then lock the whole team together in one final step
        </p>
      </div>

      <div className="px-[14px] py-[10px] rounded-lg bg-[#EEEDFE] text-[#3C3489] text-[13px] border border-[rgba(83,74,183,0.15)] mb-[14px] flex gap-2 items-start">
        <span>i</span>
        <div>
          Hover over the scale to understand what it means, then assess all employees using the same scale, keep EX teams within top 50% and LX teams within top 60% for Top Potential wherever possible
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
                    {item.levelBucket === 'LX' ? (
                      <strong>{pool.selected}/{pool.allowed}</strong>
                    ) : (
                      <>
                        <strong>{formatTalentBandLabel(pool.tenureGroup)}</strong>: {pool.selected}/{pool.allowed}
                      </>
                    )}
                  </div>
                ))}
              </div>
              <div className="text-[12px] mt-1">
                {item.overboard
                  ? `The ${item.levelBucket} shortlist is above the ${item.levelBucket === 'LX' ? '60%' : '50%'} threshold.`
                  : `The ${item.levelBucket} shortlist is within the ${item.levelBucket === 'LX' ? '60%' : '50%'} threshold.`}
              </div>
            </div>
          ))}
        </div>
      )}

      {ratingSections.map(section => {
        const list = section.employees.filter(e => levelFilter === 'All' || getLevelBucket(e.level) === levelFilter);
        if (!list.length) return null;
        return (
          <div key={section.key} className="mb-5">
            <div className="flex items-center gap-2 px-3 py-2 bg-[#f8f7f4] rounded-lg border border-[#e2e0d8] mb-[10px]">
              <Badge variant="manager">{section.title}</Badge>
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
          <Badge variant="manager">{completedCount}/{emps.length} fully assessed</Badge>
          <Badge variant={allLocked ? 'ok' : 'pending'}>{lockedCount}/{emps.length} locked</Badge>
        </div>
        <p className="text-[12px] text-[#8a8880] mb-4">
          Please note once assessments are locked you cant change them
        </p>
        {!currentUser.isBuHead && (
          <div className="px-[14px] py-[10px] rounded-lg bg-[#FAEEDA] text-[#854F0B] text-[13px] border border-[rgba(186,117,23,0.2)] mb-4 flex gap-2 items-start">
            <span>⚠</span>
            <div>Final decision is subject to calibration with BU Head.</div>
          </div>
        )}
        <button
          onClick={openLockReview}
          disabled={!allRated || allLocked}
          className="inline-flex items-center gap-[6px] px-[18px] py-[9px] rounded-lg text-[13px] font-medium bg-[#534AB7] text-white hover:bg-[#3C3489] disabled:bg-[#d0cec5] disabled:text-[#8a8880] disabled:cursor-not-allowed transition-all border-none cursor-pointer"
        >
          {allLocked ? 'All Assessments Locked' : 'Lock Assessment'}
        </button>
      </div>

      {showTiePopup && !tiePopupDismissed && (
        <div className="fixed inset-0 bg-[rgba(15,23,42,0.45)] z-[2000] flex items-center justify-center px-6">
          <div className="w-full max-w-[760px] bg-white border border-[#e2e0d8] rounded-[22px] shadow-2xl p-6">
            <h3 className="text-[18px] font-semibold mb-2">Tie-Break Warning</h3>
            <p className="text-[13px] text-[#8a8880] mb-4">
              These Top Potential picks are tied at the cutoff and may push the shortlist above threshold, you can set a pecking order now, or continue with the current shortlist
            </p>

            <div className="flex flex-col gap-4 max-h-[55vh] overflow-y-auto pr-1">
              {tieGroups.map(group => (
                <div key={group.groupKey} className="border border-[#e2e0d8] rounded-[16px] p-4 bg-[#f8f7f4]">
                  <div className="text-[14px] font-semibold mb-3">{poolLabel(group.levelBucket, group.tenureGroup)}</div>
                  <div className="text-[12px] text-[#8a8880] mb-3">
                    Choose {group.requiredPicks} {group.requiredPicks === 1 ? 'employee' : 'employees'} to keep as Top Potential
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
                  if (dismissedTieKey) sessionStorage.setItem(dismissedTieKey, tieSignature);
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

      {showLockReview && (
        <div className="fixed inset-0 bg-[rgba(15,23,42,0.45)] z-[2000] flex items-center justify-center px-6">
          <div className="w-full max-w-[820px] bg-white border border-[#e2e0d8] rounded-[22px] shadow-2xl p-6">
            <h3 className="text-[18px] font-semibold mb-2">Review & Finalize</h3>
            <p className="text-[13px] text-[#8a8880] mb-4">
              Confirm the scores below before locking, please note your assessment cannot be altered after it has been locked by you
            </p>

            <div className="max-h-[55vh] overflow-y-auto border border-[#e2e0d8] rounded-[16px]">
              <div className="grid grid-cols-[minmax(0,1.6fr)_90px_1fr_1fr] gap-3 px-4 py-3 bg-[#f8f7f4] text-[11px] font-semibold uppercase tracking-wide text-[#8a8880] border-b border-[#e2e0d8]">
                <div>Employee</div>
                <div>Score</div>
                <div>Competencies</div>
                <div>Status</div>
              </div>
              {reviewRows.map(employee => {
                const rating = ratings[employee.empId];
                const score = calcScore(rating);
                const levelLabel = formatLevelLabel(employee.level || '');
                return (
                  <div
                    key={employee.empId}
                    className="grid grid-cols-[minmax(0,1.6fr)_90px_1fr_1fr] gap-3 px-4 py-3 border-b border-[#f0ede8] last:border-b-0 items-center"
                  >
                    <div>
                      <div className="text-[13px] font-medium text-[#1a1a18]">{capitalize(employee.name)}</div>
                      <div className="text-[11px] text-[#8a8880]">
                        {employee.empId} · {levelLabel}
                        {getLevelBucket(employee.level) === 'EX' ? ` · ${formatTalentBandLabel(employee.tenureGroup)}` : ''}
                      </div>
                    </div>
                    <div className="text-[13px] font-semibold text-[#1a1a18]">{score?.toFixed(2) || '-'}</div>
                    <div className="text-[11px] text-[#5a5955]">
                      {rating ? `ACT:${rating.act} ADAPT:${rating.adapt} ALIGN:${rating.align} ANT:${rating.anticipate}` : 'Not assessed'}
                    </div>
                    <div className="text-[11px] text-[#8a8880]">
                      {rating?.locked ? 'Locked' : 'Under manager review'}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowLockReview(false)}
                disabled={lockingAll}
                className="inline-flex items-center gap-[6px] px-[18px] py-[9px] rounded-lg text-[13px] font-medium bg-white text-[#5a5955] border border-[#d0cec5] hover:border-[#534AB7] hover:text-[#534AB7] transition-all cursor-pointer disabled:opacity-50"
              >
                Go Back And Edit
              </button>
              <button
                onClick={confirmLockAll}
                disabled={lockingAll}
                className="inline-flex items-center gap-[6px] px-[18px] py-[9px] rounded-lg text-[13px] font-medium bg-[#534AB7] text-white hover:bg-[#3C3489] disabled:opacity-50 transition-all border-none cursor-pointer"
              >
                {lockingAll ? 'Locking...' : 'Confirm And Lock Assessment'}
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
