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
  const locked = scope.filter(record => record.locked);
  const hipos = scope.filter(record => record.finalStatus.startsWith('HiPo'));
  const exRecords = scope.filter(record => record.level?.toUpperCase().includes('EX'));
  const lxRecords = scope.filter(record => record.level?.toUpperCase().includes('LX'));
  const exHipos = exRecords.filter(record => record.finalStatus.startsWith('HiPo'));
  const lxHipos = lxRecords.filter(record => record.finalStatus.startsWith('HiPo'));

  const managerGroups = [...new Set(scope.map(record => record.managerName).filter(Boolean))]
    .map(managerName => {
      const records = scope.filter(record => record.managerName === managerName);
      const lockedCount = records.filter(record => record.locked).length;
      const hipoCount = records.filter(record => record.finalStatus.startsWith('HiPo')).length;
      return {
        managerName,
        total: records.length,
        lockedCount,
        hipoCount,
        completionPct: records.length ? Math.round((lockedCount / records.length) * 100) : 0,
      };
    })
    .sort((a, b) => a.managerName.localeCompare(b.managerName));

  const hipoLabel = currentUser.isBuhr ? 'Final Top Potential' : currentUser.isBuHead ? 'Top Potential Count' : 'Top Potential Count';

  return (
    <div>
      <h2 className="text-[20px] font-bold mb-4">Dashboard</h2>

      <div className="grid grid-cols-4 gap-[14px] mb-[18px]">
        <StatCard value={`${locked.length}/${scope.length}`} label="Locked Ratings" color="var(--purple)" />
        <StatCard value={`${hipos.length}/${scope.length}`} label={hipoLabel} color="var(--teal)" />
        <StatCard value={`${exHipos.length}/${exRecords.length}`} label="EX Top Potential" color="var(--amber)" />
        <StatCard value={`${lxHipos.length}/${lxRecords.length}`} label="LX Top Potential" color="var(--coral)" />
      </div>

      <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
        <div className="flex items-center justify-between mb-[14px]">
          <div className="text-[15px] font-semibold">Manager Progress</div>
          <Badge variant="manager">{managerGroups.length} managers</Badge>
        </div>

        {managerGroups.length > 0 ? (
          <div className="flex flex-col gap-3">
            {managerGroups.map(group => (
              <div key={group.managerName} className="border border-[#eeeae2] rounded-lg px-4 py-3">
                <div className="flex items-center justify-between gap-4 mb-2">
                  <div className="text-[13px] font-medium text-[#3a3935]">{capitalize(group.managerName)}</div>
                  <div className="flex items-center gap-2 text-[12px] text-[#8a8880]">
                    <span>{group.lockedCount}/{group.total} locked</span>
                    <Badge variant={group.completionPct === 100 ? 'ok' : 'pending'}>{group.completionPct}%</Badge>
                  </div>
                </div>

                <div className="h-[6px] bg-[#e2e0d8] rounded-[3px] overflow-hidden mb-2">
                  <div
                    className="h-full rounded-[3px] transition-all duration-500"
                    style={{
                      width: `${group.completionPct}%`,
                      background: group.completionPct === 100 ? 'var(--teal)' : 'var(--purple)',
                    }}
                  />
                </div>

                <div className="text-[11px] text-[#8a8880]">{group.hipoCount}/{group.total} Top Potential</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-[13px] text-[#8a8880]">No manager-level progress is available in your scope.</div>
        )}
      </div>
    </div>
  );
}

function StatCard({ value, label, color }: { value: string; label: string; color: string }) {
  return (
    <div className="bg-white border border-[#e2e0d8] rounded-r p-4">
      <div className="text-[26px] font-bold leading-none" style={{ color }}>
        {value}
      </div>
      <div className="text-[11px] text-[#8a8880] mt-1">{label}</div>
    </div>
  );
}
