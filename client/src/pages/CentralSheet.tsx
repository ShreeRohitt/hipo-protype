import React, { useMemo, useState } from 'react';
import { useStore } from '../store';
import { capitalize, formatDecisionLabel, formatLevelLabel } from '../scoring';
import Badge from '../components/Badge';

function finalVariant(status: string) {
  if (status.startsWith('HiPo')) return 'hipo';
  if (status === 'Tie') return 'hipo';
  if (status === 'Pending') return 'pending';
  if (status === 'Not Rated') return 'pending';
  return 'not-hipo';
}

function managerVariant(decision: string) {
  if (decision === 'HiPo' || decision === 'Tie') return 'hipo';
  if (decision === 'Pending') return 'pending';
  return 'not-hipo';
}

function getSheetStatus(finalStatus: string): 'HiPo' | 'Developing' | 'Not Rated' {
  if (finalStatus.startsWith('HiPo')) return 'HiPo';
  if (
    finalStatus === 'Developing' ||
    finalStatus === 'Developing (Manager)' ||
    finalStatus === 'Not HiPo' ||
    finalStatus === 'Not HiPo (Skip Mgr)' ||
    finalStatus === 'Not HiPo (BU Head)'
  ) {
    return 'Developing';
  }
  return 'Not Rated';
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

function getSheetStage(record: any): 'Manager Level Rating Pending' | 'Skip Level Rating Pending' | 'BU Head Level Rating Pending' | 'Completed' {
  if (!record.teamLocked || !record.teamDecisionReady) {
    return 'Manager Level Rating Pending';
  }
  if (record.skipRequired && !record.skipReviewComplete && !record.buHeadDecision) {
    return 'Skip Level Rating Pending';
  }
  if (!record.buHeadDecision) {
    return 'BU Head Level Rating Pending';
  }
  return 'Completed';
}

export default function CentralSheet() {
  const { currentUser, workflowRecords } = useStore();
  const [filterMgr, setFilterMgr] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterStage, setFilterStage] = useState('');
  const [filterLevel, setFilterLevel] = useState<'All' | 'EX' | 'LX'>('All');

  if (!currentUser) return null;

  const visibleIds = currentUser.isBuHead
    ? (currentUser.buEmps || []).map(e => e.empId)
    : currentUser.isSkip
      ? (currentUser.skipEmps || []).map(e => e.empId)
      : currentUser.isBuhr
        ? (currentUser.hrEmps || []).map(e => e.empId)
        : (currentUser.myEmps || []).map(e => e.empId);

  const scope = visibleIds
    .map(id => workflowRecords[id])
    .filter(Boolean);

  const managers = [...new Set(scope.map(record => record.managerName))];

  const filtered = useMemo(() => {
    return scope.filter(record => {
      const sheetStatus = getSheetStatus(record.finalStatus);
      const sheetStage = getSheetStage(record);
      if (filterMgr && record.managerName !== filterMgr) return false;
      if (filterStatus && sheetStatus !== filterStatus) return false;
      if (filterStage && sheetStage !== filterStage) return false;
      if (filterLevel !== 'All' && !String(record.level || '').toUpperCase().includes(filterLevel)) return false;
      return true;
    });
  }, [scope, filterMgr, filterStatus, filterStage, filterLevel]);

  const exportXlsx = async () => {
    try {
      const resp = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:3001/api'}/workflow/export.xlsx`, {
        headers: { Authorization: `Bearer ${localStorage.getItem('hipo_token')}` },
      });
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `top_potential_workflow_${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Excel export failed:', err);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-[20px] font-bold">BU Overview</h2>
        </div>
        <button
          onClick={exportXlsx}
          className="inline-flex items-center gap-[6px] px-3 py-[5px] rounded-[6px] text-[12px] font-medium bg-white text-[#5a5955] border border-[#d0cec5] hover:border-[#0F6E56] hover:text-[#0F6E56] transition-all cursor-pointer"
        >
          Export Excel
        </button>
      </div>

      <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
        <div className="flex gap-[10px] flex-wrap mb-3">
          <select value={filterMgr} onChange={e => setFilterMgr(e.target.value)} className="w-[190px] px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px]">
            <option value="">All Managers</option>
            {managers.map(manager => (
              <option key={manager} value={manager}>{capitalize(manager)}</option>
            ))}
          </select>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="w-[170px] px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px]">
            <option value="">Statuses</option>
            {['HiPo', 'Developing', 'Not Rated'].map(status => (
              <option key={status} value={status}>{formatDecisionLabel(status)}</option>
            ))}
          </select>
          <select value={filterStage} onChange={e => setFilterStage(e.target.value)} className="w-[180px] px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px]">
            <option value="">Stages</option>
            {['Manager Level Rating Pending', 'Skip Level Rating Pending', 'BU Head Level Rating Pending', 'Completed'].map(stage => (
              <option key={stage} value={stage}>{stage}</option>
            ))}
          </select>
          <select value={filterLevel} onChange={e => setFilterLevel(e.target.value as 'All' | 'EX' | 'LX')} className="w-[140px] px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px]">
            <option value="All">Level</option>
            <option value="EX">EX</option>
            <option value="LX">LX</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                {['Emp ID', 'Name', 'Manager', 'Level', 'Score', 'ACT', 'ADAPT', 'ALIGN', 'ANTICIPATE', 'System', 'Manager', 'Skip', 'BU Head', 'Final', 'Next Stage'].map((th, idx) => (
                  <th key={`${th}-${idx}`} className="text-left text-[11px] font-semibold text-[#8a8880] uppercase tracking-wider px-[10px] py-2 border-b-2 border-[#e2e0d8] whitespace-nowrap">
                    {th}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(record => (
                <tr key={record.empId} className="hover:bg-[#f8f7f4]">
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[11px] text-[#8a8880]">{record.empId}</td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[13px] font-semibold">{capitalize(record.name)}</td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[12px]">{capitalize(record.managerName)}</td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[12px]">{formatLevelLabel(record.level || '')}</td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-center text-[13px]">{record.score !== null ? record.score.toFixed(2) : '—'}</td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-center text-[13px]">{(record as any).act ?? '—'}</td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-center text-[13px]">{(record as any).adapt ?? '—'}</td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-center text-[13px]">{(record as any).align ?? '—'}</td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-center text-[13px]">{(record as any).anticipate ?? '—'}</td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
                    <Badge variant={finalVariant(record.systemDecision)}>{formatDecisionLabel(record.systemDecision)}</Badge>
                  </td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
                    <Badge variant={managerVariant(record.managerDecision)}>
                      {formatReviewDecisionLabel(record.managerDecision)}
                    </Badge>
                  </td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
                    {!record.skipRequired ? (
                      <span className="text-[11px] text-[#8a8880]">NA</span>
                    ) : record.skipDecision ? (
                      <Badge variant={record.skipDecision === 'HiPo' ? 'confirmed' : 'rejected'}>
                        {formatReviewDecisionLabel(record.skipDecision)}
                      </Badge>
                    ) : '—'}
                  </td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
                    {record.buHeadDecision ? (
                      <Badge variant={record.buHeadDecision === 'HiPo' ? 'confirmed' : 'rejected'}>
                        {formatBuHeadDecisionLabel(record.buHeadDecision)}
                      </Badge>
                    ) : '—'}
                  </td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
                    <Badge variant={finalVariant(getSheetStatus(record.finalStatus))}>
                      {formatDecisionLabel(getSheetStatus(record.finalStatus))}
                    </Badge>
                  </td>
                  <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[12px] text-[#5a5955]">{getSheetStage(record)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
