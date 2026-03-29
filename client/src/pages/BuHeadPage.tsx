import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { capitalize, formatDecisionLabel } from '../scoring';
import Badge from '../components/Badge';

function getInheritedBuDecision(record: any): 'HiPo' | 'Not HiPo' {
  if (record.skipDecision) {
    return record.skipDecision === 'HiPo' ? 'HiPo' : 'Not HiPo';
  }
  return record.managerDecision === 'HiPo' ? 'HiPo' : 'Not HiPo';
}

function formatBuHeadDecisionLabel(decision: string): string {
  if (decision === 'HiPo') return 'Top Potential';
  if (decision === 'Not HiPo') return 'Developing';
  return formatDecisionLabel(decision);
}

function levelBucket(level: string) {
  if (level?.toUpperCase().includes('LX')) return 'LX';
  if (level?.toUpperCase().includes('EX')) return 'EX';
  return '—';
}

export default function BuHeadPage() {
  const { currentUser, workflowRecords } = useStore();
  const [showFinalOnly, setShowFinalOnly] = useState(false);
  if (!currentUser || (!currentUser.isBuHead && !currentUser.isBuhr)) return null;

  const reviewScope = currentUser.isBuHead ? currentUser.buEmps || [] : currentUser.hrEmps || [];
  const scope = Object.values(workflowRecords).filter(record =>
    reviewScope.some(employee => employee.empId === record.empId)
  );
  const shortlisted = scope;

  const byMgr: Record<string, typeof shortlisted> = {};
  shortlisted.forEach(record => {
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

  const managerHipoCount = shortlisted.filter(record => record.managerDecision === 'HiPo').length;

  return (
    <div>
      <h2 className="text-[20px] font-bold mb-[6px]">{currentUser.isBuhr ? 'BU HR Proxy Review' : 'BU Head - Final Review'}</h2>
      <p className="text-[13px] text-[#8a8880] mb-4">
        Review the full BU decision flow after manager and skip review. {currentUser.isBuhr ? 'BU HR can act as a proxy for BU Head when needed.' : 'BU Head becomes the last business approver before BUHR export.'}
      </p>

      <div className="flex items-center gap-[14px] mb-[18px]">
        <div className="grid grid-cols-2 gap-[14px] flex-1 max-w-[420px]">
          <StatCard value={`${scope.length}`} label="Employees in Scope" color="var(--purple)" />
          <StatCard value={`${managerHipoCount}/${scope.length}`} label="Manager Top Potential" color="var(--teal)" />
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
              <label className="block text-[12px] font-medium text-[#5a5955] mb-2">Choose Manager</label>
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
        const allRecords = (byMgr[selectedManagerName] || []).filter(record => levelFilter === 'All' || levelBucket(record.level) === levelFilter);
        const displayRecords = showFinalOnly ? allRecords.filter(r => r.finalStatus.startsWith('HiPo')) : allRecords;
        return (
          <div key={selectedManagerName} className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card mb-4">
            <div className="flex items-center justify-between mb-[14px]">
              <div className="text-[15px] font-semibold">{capitalize(selectedManagerName)}</div>
              <Badge variant="manager">{displayRecords.length} employees</Badge>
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

      {shortlisted.length === 0 && (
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

  useEffect(() => {
    if (!record) return;
    if (record.buHeadDecision) {
      setDecision(record.buHeadDecision);
      setJustification(record.buHeadJustification);
      return;
    }
    setDecision('');
    setJustification('');
  }, [record]);

  if (!record) return null;

  const canAct = record.teamDecisionReady;

  const handleSave = () => {
    const effectiveDecision = decision || getInheritedBuDecision(record);
    if (decision && !justification.trim()) {
      showToast('Justification is required.', 'warn');
      return;
    }
    const effectiveJustification = decision
      ? justification.trim()
      : effectiveDecision === 'HiPo'
        ? 'BU Head retained the current Top Potential recommendation.'
        : 'BU Head retained the current Developing recommendation.';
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
        <Badge variant={record.systemDecision === 'HiPo' ? 'hipo' : record.systemDecision === 'Tie' ? 'tie' : record.systemDecision === 'Pending' ? 'pending' : 'developing'}>
          {formatDecisionLabel(record.systemDecision)}
        </Badge>
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        <Badge variant="override">{formatDecisionLabel(record.managerDecision)}</Badge>
        {record.managerJustification && (
          <div className="text-[10px] text-[#8a8880]">"{record.managerJustification.substring(0, 40)}..."</div>
        )}
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        {!record.skipRequired ? (
          <span className="text-[11px] text-[#8a8880]">NA</span>
        ) : record.skipDecision ? (
          <Badge variant={record.skipDecision === 'HiPo' ? 'confirmed' : 'rejected'}>{formatDecisionLabel(record.skipDecision)}</Badge>
        ) : (
          <span className="text-[11px] text-[#8a8880]">No override</span>
        )}
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        <Badge variant={record.finalStatus.startsWith('HiPo') ? 'hipo' : record.finalStatus === 'Pending' ? 'pending' : record.finalStatus === 'Tie' ? 'tie' : 'not-hipo'}>
          {formatDecisionLabel(record.finalStatus)}
        </Badge>
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        {!canAct && (
          <div className="text-[11px] text-[#8a8880] mb-[4px]">
            Awaiting skip completion
          </div>
        )}
        <div className="min-w-[210px]">
          <select
            value={decision}
            onChange={e => setDecision(e.target.value as 'HiPo' | 'Not HiPo' | '')}
            disabled={!canAct}
            className="w-full px-2 py-[5px] border border-[#d0cec5] rounded-md text-[12px] mb-[3px]"
          >
            <option value="">- No override -</option>
            <option value="HiPo">Mark as Top Potential</option>
            <option value="Not HiPo">Remove from Top Potential</option>
          </select>
          <textarea
            value={justification}
            onChange={e => setJustification(e.target.value)}
            disabled={!canAct || !decision}
            placeholder={decision ? 'Justification required for override...' : 'Justification is only needed if you choose an override'}
            className="w-full px-2 py-[5px] border border-[#d0cec5] rounded-md text-[12px] min-h-[40px] resize-y"
          />
          <div className={`text-[10px] mt-[2px] ${decision ? (justification.trim() ? 'text-[#8a8880]' : 'text-[#854F0B]') : 'text-[#8a8880]'}`}>
            {decision ? (justification.trim() ? 'Justification added' : 'Justification required') : `Will retain ${formatBuHeadDecisionLabel(getInheritedBuDecision(record))}`}
          </div>
          <div className="flex gap-1 mt-[3px]">
            <button
              onClick={handleSave}
              disabled={!canAct}
              className="px-3 py-[5px] rounded-[6px] text-[12px] font-medium bg-[#0F6E56] text-white hover:bg-[#085041] transition-all border-none cursor-pointer disabled:opacity-50"
            >
              {decision ? 'Save' : 'Save Current'}
            </button>
            {record.buHeadDecision && (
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

function StatCard({ value, label, color }: { value: string; label: string; color: string }) {
  return (
    <div className="bg-white border border-[#e2e0d8] rounded-r p-4">
      <div className="text-[26px] font-bold leading-none" style={{ color }}>{value}</div>
      <div className="text-[11px] text-[#8a8880] mt-1">{label}</div>
    </div>
  );
}
