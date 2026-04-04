import React, { useMemo, useState } from 'react';
import { useStore } from '../store';
import { capitalize, formatDecisionLabel, formatLevelChip, formatLevelLabel, formatTalentBandLabel } from '../scoring';
import Badge from '../components/Badge';

type DetailView = 'locked' | 'hipo' | 'developing' | 'ex' | 'lx' | null;

function getLevelBucket(level: string | undefined | null): 'EX' | 'LX' | '' {
  const normalized = String(level || '').trim().toUpperCase();
  if (normalized.includes('EX')) return 'EX';
  if (normalized.includes('LX')) return 'LX';
  return '';
}

function decisionBucket(record: any) {
  if (!record.locked || record.score == null || record.finalStatus === 'Pending') return 2;
  if (record.finalStatus.startsWith('HiPo') || record.finalStatus === 'Tie') return 0;
  return 1;
}

function sortForDashboard(records: any[]) {
  return [...records].sort((a, b) => {
    const levelOrder = (getLevelBucket(a.level) === 'EX' ? 0 : 1) - (getLevelBucket(b.level) === 'EX' ? 0 : 1);
    if (levelOrder !== 0) return levelOrder;

    const decisionOrder = decisionBucket(a) - decisionBucket(b);
    if (decisionOrder !== 0) return decisionOrder;

    const scoreA = a.score ?? -1;
    const scoreB = b.score ?? -1;
    if (scoreB !== scoreA) return scoreB - scoreA;

    return String(a.name || '').localeCompare(String(b.name || ''));
  });
}

export default function Dashboard() {
  const { currentUser, workflowRecords } = useStore();
  const [detailView, setDetailView] = useState<DetailView>(null);
  const [lockedLevelFilter, setLockedLevelFilter] = useState<'All' | 'EX' | 'LX'>('All');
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
  const developing = scope.filter(
    record => record.locked && record.score != null && record.finalStatus !== 'Pending' && !record.finalStatus.startsWith('HiPo') && record.finalStatus !== 'Tie'
  );
  const exRecords = scope.filter(record => getLevelBucket(record.level) === 'EX');
  const lxRecords = scope.filter(record => getLevelBucket(record.level) === 'LX');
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

  const detailConfig = useMemo(() => {
    switch (detailView) {
      case 'locked':
        return {
          title: 'Assessed Employees',
          badge: `${locked.length} employees`,
          records: sortForDashboard(locked),
        };
      case 'hipo':
        return {
          title: 'Total Top Potential Count',
          badge: `${hipos.length} employees`,
          records: sortForDashboard(hipos),
        };
      case 'developing':
        return {
          title: 'Total Developing Count',
          badge: `${developing.length} employees`,
          records: sortForDashboard(developing),
        };
      case 'ex':
        return {
          title: 'Total EX Top Potential',
          badge: `${exHipos.length} employees`,
          records: [...exHipos].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || String(a.name || '').localeCompare(String(b.name || ''))),
        };
      case 'lx':
        return {
          title: 'Total LX Top Potential',
          badge: `${lxHipos.length} employees`,
          records: [...lxHipos].sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || String(a.name || '').localeCompare(String(b.name || ''))),
        };
      default:
        return null;
    }
  }, [detailView, developing, exHipos, hipos, locked, lxHipos]);

  const lockedManagerGroups = useMemo(() => {
    const filtered = locked.filter(record => lockedLevelFilter === 'All' || getLevelBucket(record.level) === lockedLevelFilter);
    return [...new Set(filtered.map(record => record.managerName).filter(Boolean))]
      .map(managerName => ({
        managerName,
        records: sortForDashboard(filtered.filter(record => record.managerName === managerName)),
      }))
      .filter(group => group.records.length > 0)
      .sort((a, b) => a.managerName.localeCompare(b.managerName));
  }, [locked, lockedLevelFilter]);

  return (
    <div>
      <h2 className="text-[20px] font-bold mb-4">Dashboard</h2>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-[14px] mb-[18px]">
        <StatCard value={`${locked.length}/${scope.length}`} label="Assessed Employees" color="var(--purple)" active={detailView === 'locked'} onClick={() => setDetailView('locked')} />
        <StatCard value={`${hipos.length}/${scope.length}`} label="Total Employee in Top Potential Count" color="var(--teal)" active={detailView === 'hipo'} onClick={() => setDetailView('hipo')} />
        <StatCard value={`${developing.length}/${scope.length}`} label="Total Employee in Developing Count" color="#BA7517" active={detailView === 'developing'} onClick={() => setDetailView('developing')} />
        <StatCard value={`${exHipos.length}/${exRecords.length}`} label="Total Employee in EX Top Potential" color="var(--amber)" active={detailView === 'ex'} onClick={() => setDetailView('ex')} />
        <StatCard value={`${lxHipos.length}/${lxRecords.length}`} label="Total Employee in LX Top Potential" color="var(--coral)" active={detailView === 'lx'} onClick={() => setDetailView('lx')} />
      </div>

      {detailConfig ? (
        <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
          <div className="flex items-center justify-between mb-[14px] gap-3 flex-wrap">
            <div className="text-[15px] font-semibold">{detailConfig.title}</div>
            <div className="flex items-center gap-2 flex-wrap">
              <Badge variant="manager">{detailConfig.badge}</Badge>
              {detailView === 'locked' && (
                <select
                  value={lockedLevelFilter}
                  onChange={e => setLockedLevelFilter(e.target.value as 'All' | 'EX' | 'LX')}
                  className="px-3 py-[7px] border border-[#d0cec5] rounded-lg text-[12px]"
                >
                  <option value="All">All</option>
                  <option value="EX">EX</option>
                  <option value="LX">LX</option>
                </select>
              )}
              <button
                onClick={() => setDetailView(null)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg bg-white text-[#3a3935] border border-[#e2e0d8] hover:border-[#534AB7] hover:text-[#534AB7]"
              >
                Close
              </button>
            </div>
          </div>

          {detailView === 'locked' ? (
            lockedManagerGroups.length > 0 ? (
              <div className="flex flex-col gap-4">
                {lockedManagerGroups.map(group => (
                  <div key={group.managerName} className="border border-[#eeeae2] rounded-lg p-4">
                    <div className="flex items-center justify-between mb-3">
                      <div className="text-[13px] font-medium text-[#3a3935]">{capitalize(group.managerName)}</div>
                      <Badge variant="manager">{group.records.length} employees</Badge>
                    </div>

                    <div className="flex flex-col gap-3">
                      {group.records.map(record => {
                        const level = formatLevelLabel(record.level || '');
                        const levelChip = formatLevelChip(record.level || '', record.designation || '');
                        const statusLabel = !record.locked || record.score == null || record.finalStatus === 'Pending'
                          ? 'Not Rated'
                          : formatDecisionLabel(record.finalStatus);
                        const variant = statusLabel === 'Not Rated'
                          ? 'pending'
                          : record.finalStatus.startsWith('HiPo') || record.finalStatus === 'Tie'
                            ? 'hipo'
                            : 'developing';

                        return (
                          <div key={record.empId} className="border border-[#eeeae2] rounded-lg px-4 py-3 flex items-center justify-between gap-4">
                            <div>
                              <div className="text-[13px] font-medium text-[#3a3935] flex items-center gap-2">
                                <span>{capitalize(record.name)}</span>
                                <span className="px-2 py-[2px] rounded-full text-[10px] font-semibold bg-[#f0eeea] text-[#5a5955]">
                                  {levelChip}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#8a8880]">
                                {record.empId}
                                {level === 'EX' ? ` · ${formatTalentBandLabel(record.tenureGroup)}` : ''}
                              </div>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="text-[12px] font-semibold text-[#3a3935] min-w-[48px] text-right">
                                {record.score != null ? record.score.toFixed(2) : '—'}
                              </div>
                              <Badge variant={variant as any}>{statusLabel}</Badge>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[13px] text-[#8a8880]">No locked records available for this level filter.</div>
            )
          ) : detailConfig.records.length > 0 ? (
            <div className="flex flex-col gap-3">
              {detailConfig.records.map(record => {
                const level = formatLevelLabel(record.level || '');
                const levelChip = formatLevelChip(record.level || '', record.designation || '');
                const statusLabel = !record.locked || record.score == null || record.finalStatus === 'Pending'
                  ? 'Not Rated'
                  : formatDecisionLabel(record.finalStatus);
                const variant = statusLabel === 'Not Rated'
                  ? 'pending'
                  : record.finalStatus.startsWith('HiPo') || record.finalStatus === 'Tie'
                    ? 'hipo'
                    : 'developing';

                return (
                  <div key={record.empId} className="border border-[#eeeae2] rounded-lg px-4 py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13px] font-medium text-[#3a3935] flex items-center gap-2">
                        <span>{capitalize(record.name)}</span>
                        <span className="px-2 py-[2px] rounded-full text-[10px] font-semibold bg-[#f0eeea] text-[#5a5955]">
                          {levelChip}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#8a8880]">
                        {record.empId} · {capitalize(record.managerName || '')}
                        {level === 'EX' ? ` · ${formatTalentBandLabel(record.tenureGroup)}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-[12px] font-semibold text-[#3a3935] min-w-[48px] text-right">
                        {record.score != null ? record.score.toFixed(2) : '—'}
                      </div>
                      <Badge variant={variant as any}>{statusLabel}</Badge>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-[13px] text-[#8a8880]">No records available for this view.</div>
          )}
        </div>
      ) : (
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
      )}
    </div>
  );
}

function StatCard({
  value,
  label,
  color,
  active,
  onClick,
}: {
  value: string;
  label: string;
  color: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`bg-white border rounded-r p-4 text-left transition-all cursor-pointer ${active ? 'border-[#534AB7] shadow-[0_8px_18px_rgba(83,74,183,0.12)]' : 'border-[#e2e0d8] hover:border-[#cfcadf] hover:shadow-[0_6px_16px_rgba(15,23,42,0.06)]'}`}
    >
      <div className="text-[26px] font-bold leading-none" style={{ color }}>
        {value}
      </div>
      <div className="text-[11px] text-[#8a8880] mt-1">{label}</div>
    </button>
  );
}
