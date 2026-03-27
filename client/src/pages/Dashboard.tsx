// Dashboard — Stats and charts

import React from 'react';
import { useStore } from '../store';
import { calcScore, systemDecision, effectiveStatus, capitalize } from '../scoring';
import Badge from '../components/Badge';

export default function Dashboard() {
  const { currentUser, employees, ratings, mgrOverrides, skipOverrides, buOverrides } = useStore();
  if (!currentUser) return null;

  // Determine visible scope
  const scope = currentUser.isBuHead
    ? (currentUser.buEmps || [])
    : currentUser.isSkip
      ? (currentUser.skipEmps || [])
      : currentUser.isBuhr
        ? (currentUser.hrEmps || [])
        : (currentUser.myEmps || []);

  const rated = scope.filter(e => ratings[e.empId]?.locked);
  const hipos = scope.filter(e => effectiveStatus(e.empId, scope, ratings, mgrOverrides, skipOverrides, buOverrides).startsWith('HiPo'));
  const ties = scope.filter(e => systemDecision(e.empId, scope, ratings) === 'Tie');
  const allOvIds = [...new Set([
    ...Object.keys(mgrOverrides),
    ...Object.keys(skipOverrides),
    ...Object.keys(buOverrides),
  ])].filter(id => scope.find(e => e.empId === id));

  // Manager stats
  const mgrNames = [...new Set(scope.map(e => e.managerName))];
  const mgrStats = mgrNames.map(mn => {
    const emps = scope.filter(e => e.managerName === mn);
    const rt = emps.filter(e => ratings[e.empId]?.locked);
    const hi = emps.filter(e => effectiveStatus(e.empId, emps, ratings, mgrOverrides, skipOverrides, buOverrides).startsWith('HiPo'));
    const ti = emps.filter(e => systemDecision(e.empId, emps, ratings) === 'Tie');
    const pct = emps.length ? Math.round(rt.length / emps.length * 100) : 0;
    return { mn, total: emps.length, rated: rt.length, hipos: hi.length, ties: ti.length, pct };
  });

  // Score distribution
  const scored = scope.map(e => calcScore(ratings[e.empId])).filter((s): s is number => s !== null);
  const bins = [
    { l: '1.0–1.9', min: 1, max: 2, c: 0 },
    { l: '2.0–2.4', min: 2, max: 2.5, c: 0 },
    { l: '2.5–2.9', min: 2.5, max: 3, c: 0 },
    { l: '3.0–3.4', min: 3, max: 3.5, c: 0 },
    { l: '3.5–4.0', min: 3.5, max: 4.01, c: 0 },
  ];
  scored.forEach(s => {
    const b = bins.find(b => s >= b.min && s < b.max);
    if (b) b.c++;
  });
  const maxBin = Math.max(...bins.map(b => b.c), 1);

  return (
    <div>
      <h2 className="text-[20px] font-bold mb-4">Dashboard</h2>

      {/* Top stats */}
      <div className="grid grid-cols-4 gap-[14px] mb-[18px]">
        <div className="bg-white border border-[#e2e0d8] rounded-r p-4">
          <div className="text-[26px] font-bold leading-none" style={{ color: 'var(--purple)' }}>{rated.length}/{scope.length}</div>
          <div className="text-[11px] text-[#8a8880] mt-1">Employees Rated</div>
          <div className="h-[6px] bg-[#e2e0d8] rounded-[3px] overflow-hidden mt-2">
            <div className="h-full rounded-[3px] transition-all duration-500" style={{ width: `${scope.length ? rated.length / scope.length * 100 : 0}%`, background: 'var(--purple)' }} />
          </div>
        </div>
        <div className="bg-white border border-[#e2e0d8] rounded-r p-4">
          <div className="text-[26px] font-bold leading-none" style={{ color: 'var(--teal)' }}>{hipos.length}</div>
          <div className="text-[11px] text-[#8a8880] mt-1">HiPos</div>
          <div className="text-[12px] text-[#5a5955] mt-[6px]">{rated.length ? Math.round(hipos.length / rated.length * 100) : 0}% of rated</div>
        </div>
        <div className="bg-white border border-[#e2e0d8] rounded-r p-4">
          <div className="text-[26px] font-bold leading-none" style={{ color: 'var(--amber)' }}>{ties.length}</div>
          <div className="text-[11px] text-[#8a8880] mt-1">Ties Pending</div>
        </div>
        <div className="bg-white border border-[#e2e0d8] rounded-r p-4">
          <div className="text-[26px] font-bold leading-none" style={{ color: 'var(--coral)' }}>{allOvIds.length}</div>
          <div className="text-[11px] text-[#8a8880] mt-1">Total Overrides</div>
        </div>
      </div>

      {/* Two-column: Manager Completion + HiPos by Manager */}
      <div className="grid grid-cols-2 gap-4 mb-[18px]">
        <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
          <div className="text-[15px] font-semibold mb-[14px]">Manager Completion</div>
          {mgrStats.map(s => (
            <div key={s.mn} className="mb-3">
              <div className="flex justify-between mb-1">
                <span className="text-[13px] font-medium">{capitalize(s.mn)}</span>
                <span className="text-[12px] text-[#8a8880]">
                  {s.rated}/{s.total} <Badge variant={s.pct === 100 ? 'ok' : 'pending'}>{s.pct}%</Badge>
                </span>
              </div>
              <div className="h-[6px] bg-[#e2e0d8] rounded-[3px] overflow-hidden">
                <div className="h-full rounded-[3px] transition-all duration-500" style={{ width: `${s.pct}%`, background: s.pct === 100 ? 'var(--teal)' : 'var(--purple)' }} />
              </div>
            </div>
          ))}
        </div>
        <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
          <div className="text-[15px] font-semibold mb-[14px]">HiPos by Manager</div>
          {mgrStats.map(s => (
            <div key={s.mn} className="flex items-center gap-[10px] mb-2">
              <div className="text-[12px] text-[#5a5955] w-[150px] flex-shrink-0 overflow-hidden text-ellipsis whitespace-nowrap">
                {capitalize(s.mn).split(' ')[0]}
              </div>
              <div className="flex-1 h-2 bg-[#e2e0d8] rounded overflow-hidden">
                <div className="h-full rounded transition-all duration-500" style={{ width: `${s.total ? s.hipos / s.total * 100 : 0}%`, background: 'var(--teal)' }} />
              </div>
              <div className="text-[11px] text-[#8a8880] min-w-[30px] text-right">
                {s.hipos}<span className="text-[#8a8880]">/{s.total}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Score distribution */}
      {scored.length > 0 && (
        <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
          <div className="text-[15px] font-semibold mb-[14px]">Score Distribution</div>
          {bins.map(b => (
            <div key={b.l} className="flex items-center gap-[10px] mb-2">
              <div className="text-[12px] text-[#5a5955] w-[150px] flex-shrink-0">{b.l}</div>
              <div className="flex-1 h-2 bg-[#e2e0d8] rounded overflow-hidden">
                <div className="h-full rounded transition-all duration-500" style={{ width: `${b.c / maxBin * 100}%`, background: 'var(--purple)' }} />
              </div>
              <div className="text-[11px] text-[#8a8880] min-w-[30px] text-right">{b.c}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
