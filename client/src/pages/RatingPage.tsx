import React from 'react';
import { useStore } from '../store';
import EmpBlock from '../components/EmpBlock';
import Badge from '../components/Badge';

function isComplete(rating: any) {
  return !!rating && rating.act != null && rating.adapt != null && rating.align != null && rating.anticipate != null;
}

export default function RatingPage() {
  const { currentUser, ratings, lockAll } = useStore();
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
        <div>Rate all 4 competencies for each employee. Once the full team is locked, ratings cannot be changed.</div>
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
