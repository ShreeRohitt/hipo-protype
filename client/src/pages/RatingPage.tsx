import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import EmpBlock from '../components/EmpBlock';
import Badge from '../components/Badge';

function isComplete(rating: any) {
  return !!rating && rating.act != null && rating.adapt != null && rating.align != null && rating.anticipate != null;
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
      const levelBucket = record.level?.toUpperCase().includes('LX') ? 'LX' : 'EX';
      const key = `${record.tenureGroup}__${levelBucket}`;
      if (!grouped[key]) grouped[key] = [];
      grouped[key].push(record);
    });
    return Object.entries(grouped).map(([groupKey, records]) => {
      const [tenureGroup, levelBucket] = groupKey.split('__');
      return { groupKey, tenureGroup, levelBucket, records };
    });
  }, [emps, workflowRecords]);
  const [tieSelections, setTieSelections] = useState<Record<string, string>>({});
  const [savingTies, setSavingTies] = useState(false);

  useEffect(() => {
    if (!tieGroups.length) {
      setTieSelections({});
      return;
    }
    setTieSelections(current => {
      const next = { ...current };
      for (const group of tieGroups) {
        if (!next[group.groupKey] || !group.records.some(record => record.empId === next[group.groupKey])) {
          next[group.groupKey] = '';
        }
      }
      return next;
    });
  }, [tieGroups]);

  const resolveTies = async () => {
    for (const group of tieGroups) {
      if (!tieSelections[group.groupKey]) {
        showToast(`Pick one Top Potential for the ${group.levelBucket} ${group.tenureGroup} tie group.`, 'warn');
        return;
      }
    }

    setSavingTies(true);
    try {
      for (const group of tieGroups) {
        const selectedEmpId = tieSelections[group.groupKey];
        for (const record of group.records) {
          const decision = record.empId === selectedEmpId ? 'HiPo' : 'Not HiPo';
          const justification = record.empId === selectedEmpId
            ? `Manager tie-break selection recorded for ${group.levelBucket} ${group.tenureGroup} after final team lock and mandatory tie resolution.`
            : `Manager tie-break exclusion recorded for ${group.levelBucket} ${group.tenureGroup} after final team lock and mandatory tie resolution.`;
          await saveMgrOverride(record.empId, decision, justification);
        }
      }
      await fetchInitialData();
      setTieSelections({});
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
        <div>Hover over each rating to understand what it means, then rate all employees using the same scale. Once the full team is locked, ratings cannot be changed.</div>
      </div>

      {['0-3 years', '3+ years'].map(g => {
        const list = groups[g];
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

      {allLocked && tieGroups.length > 0 && (
        <div className="fixed inset-0 bg-[rgba(15,23,42,0.45)] z-[2000] flex items-center justify-center px-6">
          <div className="w-full max-w-[720px] bg-white border border-[#e2e0d8] rounded-[22px] shadow-2xl p-6">
            <h3 className="text-[18px] font-semibold mb-2">Resolve Tie Before Moving Forward</h3>
            <p className="text-[13px] text-[#8a8880] mb-4">
              One Top Potential must be chosen for each tied EX or LX group before skip or BU Head review can continue.
            </p>

            <div className="flex flex-col gap-4">
              {tieGroups.map(group => (
                <div key={group.groupKey} className="border border-[#e2e0d8] rounded-[16px] p-4 bg-[#f8f7f4]">
                  <div className="text-[14px] font-semibold mb-3">{group.levelBucket} · {group.tenureGroup}</div>
                  <div className="grid gap-2">
                    {group.records.map(record => (
                      <label key={record.empId} className="flex items-center gap-3 px-3 py-3 rounded-[12px] bg-white border border-[#e2e0d8] cursor-pointer">
                        <input
                          type="radio"
                          name={`tie-${group.groupKey}`}
                          checked={tieSelections[group.groupKey] === record.empId}
                          onChange={() => setTieSelections(current => ({ ...current, [group.groupKey]: record.empId }))}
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

            <div className="mt-5 flex justify-end">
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
