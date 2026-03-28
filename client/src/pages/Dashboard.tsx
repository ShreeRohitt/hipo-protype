import React from 'react';
import { useStore } from '../store';
import { capitalize } from '../scoring';
import Badge from '../components/Badge';

export default function Dashboard() {
  const { currentUser, workflowRecords } = useStore();
  if (!currentUser) return null;

  const visibleIds = currentUser.isBuHead
    ? (currentUser.buEmps || []).map(e => e.empId)
    : currentUser.isSkip
      ? (currentUser.skipEmps || []).map(e => e.empId)
      : currentUser.isBuhr
        ? (currentUser.hrEmps || []).map(e => e.empId)
        : (currentUser.myEmps || []).map(e => e.empId);

  const scope = visibleIds.map(id => workflowRecords[id]).filter(Boolean);
  const rated = scope.filter(record => record.locked);
  const hipos = scope.filter(record => record.finalStatus.startsWith('HiPo'));
  const ties = scope.filter(record => record.finalStatus === 'Tie');
  const reviewed = scope.filter(record => record.nextStage === 'Final');

  const managerGroups = [...new Set(scope.map(record => record.managerName))].map(managerName => {
    const records = scope.filter(record => record.managerName === managerName);
    const locked = records.filter(record => record.locked).length;
    const hipoCount = records.filter(record => record.finalStatus.startsWith('HiPo')).length;
    return {
      managerName,
      total: records.length,
      locked,
      hipoCount,
      pct: records.length ? Math.round((locked / records.length) * 100) : 0,
    };
  });

  return (
    <div>
      <h2 className="text-[20px] font-bold mb-4">Dashboard</h2>

      <div className="grid grid-cols-4 gap-[14px] mb-[18px]">
        <StatCard value={`${rated.length}/${scope.length}`} label="Locked Ratings" color="var(--purple)" />
        <StatCard value={`${hipos.length}`} label="Final HiPos" color="var(--teal)" />
        <StatCard value={`${ties.length}`} label="Manager Ties" color="var(--amber)" />
        <StatCard value={`${reviewed.length}`} label="Finalised Records" color="var(--coral)" />
      </div>

      <div className="grid grid-cols-2 gap-4 mb-[18px]">
        <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
          <div className="text-[15px] font-semibold mb-[14px]">Manager Progress</div>
          {managerGroups.map(group => (
            <div key={group.managerName} className="mb-3">
              <div className="flex justify-between mb-1">
                <span className="text-[13px] font-medium">{capitalize(group.managerName)}</span>
                <span className="text-[12px] text-[#8a8880]">
                  {group.locked}/{group.total} <Badge variant={group.pct === 100 ? 'ok' : 'pending'}>{group.pct}%</Badge>
                </span>
              </div>
              <div className="h-[6px] bg-[#e2e0d8] rounded-[3px] overflow-hidden">
                <div className="h-full rounded-[3px] transition-all duration-500" style={{ width: `${group.pct}%`, background: group.pct === 100 ? 'var(--teal)' : 'var(--purple)' }} />
              </div>
            </div>
          ))}
        </div>
        <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
          <div className="text-[15px] font-semibold mb-[14px]">Final HiPos by Manager</div>
          {managerGroups.map(group => (
            <div key={group.managerName} className="flex items-center gap-[10px] mb-2">
              <div className="text-[12px] text-[#5a5955] w-[150px] flex-shrink-0 overflow-hidden text-ellipsis whitespace-nowrap">
                {capitalize(group.managerName)}
              </div>
              <div className="flex-1 h-2 bg-[#e2e0d8] rounded overflow-hidden">
                <div className="h-full rounded transition-all duration-500" style={{ width: `${group.total ? (group.hipoCount / group.total) * 100 : 0}%`, background: 'var(--teal)' }} />
              </div>
              <div className="text-[11px] text-[#8a8880] min-w-[30px] text-right">
                {group.hipoCount}<span className="text-[#8a8880]">/{group.total}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function StatCard({ value, label, color }: { value: string; label: string; color: string }) {
  return (
    <div className="bg-white border border-[#e2e0d8] rounded-r p-4">
      <div className="text-[26px] font-bold leading-none" style={{ color }}>{value}</div>
      <div className="text-[11px] text-[#8a8880] mt-1">{label}</div>
    </div>
  );
}
