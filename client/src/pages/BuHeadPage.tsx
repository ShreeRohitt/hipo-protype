import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { capitalize, formatDecisionLabel, formatTalentBandLabel } from '../scoring';
import Badge from '../components/Badge';

function getInheritedBuDecision(record: any): 'HiPo' | 'Not HiPo' {
  if (record.skipDecision) {
    return record.skipDecision === 'HiPo' ? 'HiPo' : 'Not HiPo';
  }
  return record.managerDecision === 'HiPo' || record.managerDecision === 'Tie' ? 'HiPo' : 'Not HiPo';
}

function formatBuHeadDecisionLabel(decision: string): string {
  if (decision === 'HiPo') return 'Top Potential';
  if (decision === 'Not HiPo') return 'Developing';
  return formatDecisionLabel(decision);
}

function formatReviewDecisionLabel(decision: string): string {
  if (decision === 'Not HiPo') return 'Developing';
  return formatDecisionLabel(decision);
}

function managerDecisionVariant(decision: string) {
  if (decision === 'HiPo' || decision === 'Tie') return 'hipo';
  if (decision === 'Pending') return 'pending';
  return 'not-hipo';
}

function levelBucket(level: string) {
  if (level?.toUpperCase().includes('LX')) return 'LX';
  if (level?.toUpperCase().includes('EX')) return 'EX';
  return '—';
}

function thresholdPct(level: 'EX' | 'LX') {
  return level === 'LX' ? 0.6 : 0.5;
}

function getCurrentBuDecision(record: any) {
  return record.buHeadDecision || record.skipDecision || record.managerDecision;
}

function getThresholdTile(records: any[], level: 'EX' | 'LX') {
  const poolLabels = level === 'LX' ? ['All LX employees'] : ['0-3 years', '3+ years'];
  const pools = poolLabels.map(label => {
    const eligible = records.filter(record =>
      levelBucket(record.level) === level && (level === 'LX' || record.tenureGroup === label)
    );
    const allowed = eligible.length ? Math.max(1, Math.ceil(eligible.length * thresholdPct(level))) : 0;
    const selected = eligible.filter(record => {
      const currentDecision = getCurrentBuDecision(record);
      return currentDecision === 'HiPo' || currentDecision === 'Tie';
    }).length;
    return {
      label: level === 'LX' ? label : formatTalentBandLabel(label),
      total: eligible.length,
      allowed,
      selected,
      overboard: allowed > 0 && selected > allowed,
    };
  }).filter(pool => pool.total > 0);
  return {
    level,
    total: pools.reduce((sum, pool) => sum + pool.total, 0),
    pools,
    overboard: pools.some(pool => pool.overboard),
  };
}

export default function BuHeadPage() {
  const { currentUser, workflowRecords } = useStore();
  const [showFinalOnly, setShowFinalOnly] = useState(false);
  if (!currentUser || (!currentUser.isBuHead && !currentUser.isBuhr)) return null;

  const reviewScope = currentUser.isBuHead ? currentUser.buEmps || [] : currentUser.hrEmps || [];
  const scope = Object.values(workflowRecords).filter(record =>
    reviewScope.some(employee => employee.empId === record.empId)
  );

  const byMgr: Record<string, typeof scope> = {};
  scope.forEach(record => {
    if (!byMgr[record.managerName]) byMgr[record.managerName] = [];
    byMgr[record.managerName].push(record);
  });

  const managerNames = useMemo(() => Object.keys(byMgr).sort((a, b) => a.localeCompare(b)), [byMgr]);
  const [selectedManagerName, setSelectedManagerName] = useState('');
  const [levelFilter, setLevelFilter] = useState<'All' | 'EX' | 'LX'>('All');

  useEffect(() => {
    if (!managerNames.length) {
      setSelectedManagerName('');
      return;
    }
    if (!managerNames.includes(selectedManagerName)) {
      setSelectedManagerName(managerNames[0]);
    }
  }, [managerNames, selectedManagerName]);

  const pageExTile = getThresholdTile(scope, 'EX');
  const pageLxTile = getThresholdTile(scope, 'LX');

  return (
    <div>
      <h2 className="text-[20px] font-bold mb-[6px]">{currentUser.isBuhr ? 'BU HR - Review & Finalize' : 'BU Head - Review & Finalize'}</h2>
      <p className="text-[13px] text-[#8a8880] mb-4">
        Please review the assessment and finalize the list of Top Potential across EX and LX levels in your business unit
      </p>

      <div className="px-[14px] py-[10px] rounded-lg bg-[#EAF3DE] text-[#3B6D11] text-[13px] border border-[rgba(59,109,17,0.16)] mb-[14px] flex gap-2 items-start">
        <span>i</span>
        <div>
          Select a manager to review that team, check the manager and skip decisions, and either retain the current outcome or apply a final BU-level override; the top quota tiles show whether the overall BU scope is above the EX or LX threshold
        </div>
      </div>

      <div className="flex items-start gap-[14px] mb-[18px]">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-[14px] flex-1">
          <StatCard value={`${scope.length}`} label="Employees in Scope" color="var(--purple)" detail="Entire BU review scope" />
          {[pageExTile, pageLxTile].filter(tile => tile.total > 0).map(tile => (
            <StatCard
              key={`page-${tile.level}-quota`}
              value={`${tile.pools.reduce((sum, pool) => sum + pool.selected, 0)}/${tile.pools.reduce((sum, pool) => sum + pool.allowed, 0)}`}
              label={`${tile.level} Top Potential`}
              detail={tile.level === 'LX' ? 'All LX employees' : tile.pools.map(pool => `${pool.label}: ${pool.selected}/${pool.allowed}`).join(' · ')}
              color={tile.overboard ? '#854F0B' : 'var(--teal)'}
              bgClass={tile.overboard ? 'bg-[#FAEEDA] border-[rgba(186,117,23,0.25)]' : 'bg-[#EAF3DE] border-[rgba(59,109,17,0.2)]'}
            />
          ))}
        </div>
        <button
          onClick={() => setShowFinalOnly(!showFinalOnly)}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg border ${showFinalOnly ? 'bg-[#0F6E56] text-white border-[#0F6E56]' : 'bg-white text-[#3a3935] border-[#e2e0d8]'}`}
        >
          {showFinalOnly ? 'Show All' : 'Final Top Potential List'}
        </button>
      </div>

      {managerNames.length > 0 && (
        <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-4 shadow-card mb-[18px]">
          <div className="flex gap-3 flex-wrap">
            <div>
              <label className="block text-[12px] font-medium text-[#5a5955] mb-2">Select Manager</label>
              <select
                value={selectedManagerName}
                onChange={e => setSelectedManagerName(e.target.value)}
                className="w-full min-w-[260px] max-w-[360px] px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px]"
              >
                {managerNames.map(managerName => (
                  <option key={managerName} value={managerName}>
                    {capitalize(managerName)}
                  </option>
                ))}
              </select>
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
        </div>
      )}

      {selectedManagerName && (() => {
        const allRecords = byMgr[selectedManagerName] || [];
        const filteredRecords = allRecords.filter(record => levelFilter === 'All' || levelBucket(record.level) === levelFilter);
        const displayRecords = showFinalOnly ? filteredRecords.filter(r => r.finalStatus.startsWith('HiPo')) : filteredRecords;
        const managerExTile = getThresholdTile(allRecords, 'EX');
        const managerLxTile = getThresholdTile(allRecords, 'LX');

        return (
          <div key={selectedManagerName} className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card mb-4">
            <div className="flex items-center justify-between mb-[14px]">
              <div className="text-[15px] font-semibold">{capitalize(selectedManagerName)}</div>
              <Badge variant="manager">{displayRecords.length} employees</Badge>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-[14px]">
              {[managerExTile, managerLxTile].filter(tile => tile.total > 0).map(tile => (
                <div
                  key={`manager-${tile.level}`}
                  className={`rounded-lg border p-4 ${tile.overboard ? 'bg-[#FAEEDA] border-[rgba(186,117,23,0.25)] text-[#854F0B]' : 'bg-[#EAF3DE] border-[rgba(59,109,17,0.2)] text-[#3B6D11]'}`}
                >
                  <div className="text-[12px] font-semibold uppercase tracking-wide mb-1">{tile.level} Manager Summary</div>
                  <div className="flex flex-col gap-1 text-[12px]">
                    {tile.level === 'LX' ? (
                      <div><strong>{tile.pools.reduce((sum, pool) => sum + pool.selected, 0)}/{tile.pools.reduce((sum, pool) => sum + pool.allowed, 0)}</strong></div>
                    ) : (
                      tile.pools.map(pool => (
                        <div key={pool.label}>
                          <strong>{pool.label}</strong>: {pool.selected}/{pool.allowed}
                        </div>
                      ))
                    )}
                  </div>
                  <div className="text-[12px] mt-1">
                    {tile.overboard ? 'This manager is above threshold.' : 'This manager is within threshold.'}
                  </div>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr>
                    {['Employee', 'Score', 'System', 'Manager', 'Skip', 'Final', 'BU Head Decision'].map(th => (
                      <th key={th} className="text-left text-[11px] font-semibold text-[#8a8880] uppercase tracking-wider px-[10px] py-2 border-b-2 border-[#e2e0d8] whitespace-nowrap">{th}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[...displayRecords].sort((a, b) => (b.score || 0) - (a.score || 0)).map(record => (
                    <BuRow key={record.empId} empId={record.empId} />
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        );
      })()}

      {scope.length === 0 && (
        <div className="text-center py-12 text-[#8a8880]">
          <div className="text-[36px] mb-[10px]">Pending</div>
          <p>No manager shortlist is available in your BU scope.</p>
        </div>
      )}
    </div>
  );
}

function BuRow({ empId }: { empId: string }) {
  const { workflowRecords, saveBuOverride, removeBuOverride, showToast } = useStore();
  const record = workflowRecords[empId];
  const [decision, setDecision] = useState<'HiPo' | 'Not HiPo' | ''>('');
  const [justification, setJustification] = useState('');
  const [showDetail, setShowDetail] = useState(false);

  const inheritedDecision = record ? getInheritedBuDecision(record) : 'Not HiPo';

  useEffect(() => {
    if (!record) return;
    if (record.buHeadDecision && record.buHeadDecision !== inheritedDecision) {
      setDecision(record.buHeadDecision);
      setJustification(record.buHeadJustification);
      return;
    }
    setDecision('');
    setJustification('');
  }, [record, inheritedDecision]);

  if (!record) return null;

  const canAct = record.teamDecisionReady && (!record.skipRequired || record.skipReviewComplete);
  const currentDecision = record.buHeadDecision || inheritedDecision;
  const retainLabel = currentDecision === 'HiPo' ? 'Retain Top Potential' : 'Retain Developing';
  const changeLabel = currentDecision === 'HiPo' ? 'Change to Developing' : 'Change to Top Potential';
  const changeDecision = currentDecision === 'HiPo' ? 'Not HiPo' : 'HiPo';
  const isChangeSelected = decision === changeDecision;
  const retainedSaved = !!record.buHeadDecision && record.buHeadDecision === inheritedDecision;

  const handleSave = () => {
    const effectiveDecision = isChangeSelected ? changeDecision : currentDecision;
    if (isChangeSelected && !justification.trim()) {
      showToast('Justification is required.', 'warn');
      return;
    }
    const effectiveJustification = isChangeSelected ? justification.trim() : '';
    saveBuOverride(record.empId, effectiveDecision, effectiveJustification);
  };

  return (
    <tr className="hover:bg-[#f8f7f4]">
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[13px]">
        <strong>{capitalize(record.name)}</strong>
        <div className="text-[10px] text-[#8a8880]">{record.empId}</div>
        <button
          onClick={() => setShowDetail(!showDetail)}
          className="mt-[3px] text-[10px] text-[#3366CC] hover:underline cursor-pointer bg-transparent border-none p-0"
        >
          {showDetail ? '▾ Hide competencies' : '▸ Show competencies'}
        </button>
        {showDetail && (
          <div className="grid grid-cols-4 gap-2 mt-2 pt-2 border-t border-[#e2e0d8]">
            {(['ACT', 'ADAPT', 'ALIGN', 'ANTICIPATE'] as const).map(k => (
              <div key={k} className="text-center">
                <span className="text-[10px] text-[#8a8884] uppercase">{k}</span>
                <div className="text-sm font-semibold text-[#3a3935]">{(record as any)[k.toLowerCase()] ?? '—'}</div>
              </div>
            ))}
          </div>
        )}
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[13px] font-semibold">
        {record.score !== null ? record.score.toFixed(2) : '—'}
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        <Badge variant={record.systemDecision === 'HiPo' || record.systemDecision === 'Tie' ? 'hipo' : record.systemDecision === 'Pending' ? 'pending' : 'developing'}>
          {formatDecisionLabel(record.systemDecision)}
        </Badge>
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        <Badge variant={managerDecisionVariant(record.managerDecision)}>{formatReviewDecisionLabel(record.managerDecision)}</Badge>
        {record.managerJustification && (
          <div className="text-[10px] text-[#8a8880]">"{record.managerJustification.substring(0, 40)}..."</div>
        )}
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        {!record.skipRequired ? (
          <span className="text-[11px] text-[#8a8880]">NA</span>
        ) : record.skipDecision ? (
          <Badge variant={record.skipDecision === 'HiPo' ? 'confirmed' : 'rejected'}>{formatReviewDecisionLabel(record.skipDecision)}</Badge>
        ) : (
          <span className="text-[11px] text-[#8a8880]">No override</span>
        )}
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        <Badge variant={record.finalStatus.startsWith('HiPo') || record.finalStatus === 'Tie' ? 'hipo' : record.finalStatus === 'Pending' ? 'pending' : 'not-hipo'}>
          {formatDecisionLabel(record.finalStatus)}
        </Badge>
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        {!canAct && (
          <div className="text-[11px] text-[#8a8880] mb-[4px]">
            {record.skipRequired && !record.skipReviewComplete ? 'Awaiting skip review' : 'Awaiting manager lock'}
          </div>
        )}
        <div className="min-w-[210px]">
          <select
            value={decision}
            onChange={e => setDecision(e.target.value as 'HiPo' | 'Not HiPo' | '')}
            disabled={!canAct}
            className="w-full px-2 py-[5px] border border-[#d0cec5] rounded-md text-[12px] mb-[3px]"
          >
            <option value="">{retainLabel}</option>
            <option value={changeDecision}>{changeLabel}</option>
          </select>
          <textarea
            value={justification}
            onChange={e => setJustification(e.target.value)}
            disabled={!canAct || !isChangeSelected}
            placeholder={isChangeSelected ? 'Comments required for change...' : 'Comments are only needed if you choose a change'}
            className="w-full px-2 py-[5px] border border-[#d0cec5] rounded-md text-[12px] min-h-[40px] resize-y"
          />
          <div className={`text-[10px] mt-[2px] ${isChangeSelected ? (justification.trim() ? 'text-[#8a8880]' : 'text-[#854F0B]') : 'text-[#8a8880]'}`}>
            {isChangeSelected
              ? (justification.trim() ? 'Comments added' : 'Comments required')
              : retainedSaved
                ? `${formatBuHeadDecisionLabel(currentDecision)} saved`
                : `Will retain ${formatBuHeadDecisionLabel(currentDecision)}`}
          </div>
          <div className="flex gap-1 mt-[3px]">
            <button
              onClick={handleSave}
              disabled={!canAct}
              className="px-3 py-[5px] rounded-[6px] text-[12px] font-medium bg-[#0F6E56] text-white hover:bg-[#085041] transition-all border-none cursor-pointer disabled:opacity-50"
            >
              {isChangeSelected ? 'Save' : retainedSaved ? 'Saved' : 'Save Current'}
            </button>
            {record.buHeadDecision && !retainedSaved && (
              <button
                onClick={() => removeBuOverride(record.empId, record.buHeadOverrideId || undefined)}
                disabled={!canAct}
                className="px-3 py-[5px] bg-[#FCEBEB] text-[#791F1F] border border-[rgba(163,45,45,0.2)] rounded-[6px] text-[12px] cursor-pointer hover:bg-[#A32D2D] hover:text-white transition-all disabled:opacity-50"
              >
                Remove
              </button>
            )}
          </div>
        </div>
      </td>
    </tr>
  );
}

function StatCard({
  value,
  label,
  color,
  detail,
  bgClass = 'bg-white border-[#e2e0d8]',
}: {
  value: string;
  label: string;
  color: string;
  detail?: string;
  bgClass?: string;
}) {
  return (
    <div className={`border rounded-r p-4 ${bgClass}`}>
      <div className="text-[26px] font-bold leading-none" style={{ color }}>{value}</div>
      <div className="text-[11px] text-[#8a8880] mt-1">{label}</div>
      {detail && <div className="text-[10px] text-[#8a8880] mt-1">{detail}</div>}
    </div>
  );
}
