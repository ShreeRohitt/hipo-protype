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

      <div className="grid grid-cols-2 gap-4 mb-[18px]">
        {/* Score Distribution */}
        <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
          <div className="text-[15px] font-semibold mb-[14px]">Score Distribution</div>
          {(() => {
            const bins = [
              { label: '1.0–1.5', min: 1.0, max: 1.5 },
              { label: '1.5–2.0', min: 1.5, max: 2.0 },
              { label: '2.0–2.5', min: 2.0, max: 2.5 },
              { label: '2.5–3.0', min: 2.5, max: 3.0 },
              { label: '3.0–3.5', min: 3.0, max: 3.5 },
              { label: '3.5–4.0', min: 3.5, max: 4.01 },
            ];
            const scored = scope.filter(r => r.score != null);
            const counts = bins.map(b => scored.filter(r => r.score! >= b.min && r.score! < b.max).length);
            const maxCount = Math.max(...counts, 1);
            return (
              <div className="flex items-end gap-2" style={{ height: 120 }}>
                {bins.map((b, i) => (
                  <div key={b.label} className="flex-1 flex flex-col items-center gap-1">
                    <span className="text-xs font-medium text-[#3a3935]">{counts[i]}</span>
                    <div
                      className="w-full rounded-t"
                      style={{
                        height: `${(counts[i] / maxCount) * 90}px`,
                        backgroundColor: i >= 4 ? '#0F6E56' : i >= 2 ? '#BA7517' : '#d0cec5',
                        minHeight: counts[i] > 0 ? 4 : 0,
                      }}
                    />
                    <span className="text-[10px] text-[#8a8884]">{b.label}</span>
                  </div>
                ))}
              </div>
            );
          })()}
        </div>

        {/* HiPo Breakdown by Tenure Band */}
        <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
          <div className="text-[15px] font-semibold mb-[14px]">HiPo Breakdown by Tenure Band</div>
          {(['0-3 years', '3+ years'] as const).map(band => {
            const bandRecords = scope.filter(r => r.tenureGroup === band);
            const hipoCount = bandRecords.filter(r => r.finalStatus.startsWith('HiPo')).length;
            const watchCount = bandRecords.filter(r => r.finalStatus === 'Watch').length;
            const devCount = bandRecords.filter(r => r.finalStatus === 'Developing').length;
            const otherCount = bandRecords.length - hipoCount - watchCount - devCount;
            const total = bandRecords.length || 1;
            return (
              <div key={band} className="mb-3">
                <div className="flex justify-between mb-1">
                  <span className="text-[13px] font-medium">{band}</span>
                  <span className="text-[12px] text-[#8a8880]">{bandRecords.length} employees</span>
                </div>
                <div className="flex h-5 rounded overflow-hidden bg-[#f0eeea]">
                  {hipoCount > 0 && <div style={{ width: `${(hipoCount / total) * 100}%` }} className="bg-[#0F6E56]" title={`HiPo: ${hipoCount}`} />}
                  {watchCount > 0 && <div style={{ width: `${(watchCount / total) * 100}%` }} className="bg-[#BA7517]" title={`Watch: ${watchCount}`} />}
                  {devCount > 0 && <div style={{ width: `${(devCount / total) * 100}%` }} className="bg-[#d0cec5]" title={`Developing: ${devCount}`} />}
                  {otherCount > 0 && <div style={{ width: `${(otherCount / total) * 100}%` }} className="bg-[#e8e6e0]" title={`Other: ${otherCount}`} />}
                </div>
              </div>
            );
          })}
          <div className="flex gap-4 mt-3 text-[10px] text-[#6a6965]">
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-[#0F6E56] inline-block" /> HiPo</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-[#BA7517] inline-block" /> Watch</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-[#d0cec5] inline-block" /> Developing</span>
            <span className="flex items-center gap-1"><span className="w-3 h-3 rounded bg-[#e8e6e0] inline-block" /> Other</span>
          </div>
        </div>
      </div>

      {/* Completion Overview */}
      <div className="grid grid-cols-4 gap-[14px] mb-[18px]">
        <StatCard value={`${scope.length}`} label="Total Employees" color="var(--purple)" />
        <StatCard value={`${scope.filter(r => r.score != null).length}`} label="Fully Rated" color="var(--teal)" />
        <StatCard value={`${rated.length}`} label="Locked" color="var(--amber)" />
        <StatCard value={`${scope.filter(r => r.score == null).length}`} label="Pending" color="var(--coral)" />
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
