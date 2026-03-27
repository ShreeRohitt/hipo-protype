// CentralSheet — Full employee table with filters and CSV export

import React, { useState, useMemo } from 'react';
import { useStore } from '../store';
import { calcScore, systemDecision, effectiveStatus, capitalize } from '../scoring';
import Badge, { getStatusVariant } from '../components/Badge';

export default function CentralSheet() {
  const { currentUser, employees, ratings, mgrOverrides, skipOverrides, buOverrides } = useStore();
  const [filterMgr, setFilterMgr] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterGroup, setFilterGroup] = useState('');

  if (!currentUser) return null;

  const scope = currentUser.isBuHead
    ? (currentUser.buEmps || [])
    : currentUser.isSkip
      ? (currentUser.skipEmps || [])
      : currentUser.isBuhr
        ? (currentUser.hrEmps || [])
        : (currentUser.myEmps || []);

  const managers = [...new Set(scope.map(e => e.managerName))];

  const filtered = useMemo(() => {
    return scope.filter(e => {
      if (filterMgr && e.managerName !== filterMgr) return false;
      if (filterGroup && e.tenureGroup !== filterGroup) return false;
      if (filterStatus) {
        const eff = effectiveStatus(e.empId, scope, ratings, mgrOverrides, skipOverrides, buOverrides);
        if (!eff.startsWith(filterStatus)) return false;
      }
      return true;
    });
  }, [scope, filterMgr, filterStatus, filterGroup, ratings, mgrOverrides, skipOverrides, buOverrides]);

  const exportCSV = () => {
    const rows = [['Emp ID', 'Name', 'Designation', 'Manager', 'Tenure', 'Group', 'ACT', 'ADAPT', 'ALIGN', 'ANT', 'Score', 'System', 'Mgr Override', 'Skip', 'BU Head', 'Final', 'Justification']];
    scope.forEach(e => {
      const r = ratings[e.empId];
      const sc = calcScore(r);
      const sys = systemDecision(e.empId, scope, ratings);
      const eff = effectiveStatus(e.empId, scope, ratings, mgrOverrides, skipOverrides, buOverrides);
      const ov = mgrOverrides[e.empId];
      const sk = skipOverrides[e.empId];
      const bov = buOverrides[e.empId];
      rows.push([
        e.empId, e.name, e.designation, e.managerName, String(e.tenure), e.tenureGroup,
        String(r?.act || ''), String(r?.adapt || ''), String(r?.align || ''), String(r?.anticipate || ''),
        sc ? sc.toFixed(2) : '', sys, ov ? ov.decision : '', sk ? sk.decision : '', bov ? bov.decision : '', eff,
        ov?.justification || sk?.justification || bov?.justification || '',
      ]);
    });
    const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
    a.download = `hipo_export_${new Date().toLocaleDateString('en-IN').replace(/\//g, '-')}.csv`;
    a.click();
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-[20px] font-bold">Central Sheet</h2>
          <p className="text-[13px] text-[#8a8880] mt-[2px]">Employee-wise status — scoped to your access</p>
        </div>
        <button
          onClick={exportCSV}
          className="inline-flex items-center gap-[6px] px-3 py-[5px] rounded-[6px] text-[12px] font-medium bg-white text-[#5a5955] border border-[#d0cec5] hover:border-[#534AB7] hover:text-[#534AB7] transition-all cursor-pointer"
        >
          ↓ Export CSV
        </button>
      </div>

      <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
        {/* Filters */}
        <div className="flex gap-[10px] flex-wrap mb-3">
          <select value={filterMgr} onChange={e => setFilterMgr(e.target.value)} className="w-[190px] px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px]">
            <option value="">All Managers</option>
            {managers.map(m => <option key={m} value={m}>{capitalize(m)}</option>)}
          </select>
          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} className="w-[150px] px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px]">
            <option value="">All Statuses</option>
            <option>HiPo</option>
            <option>Watch</option>
            <option>Developing</option>
            <option>Tie</option>
            <option value="Pending">Not Rated</option>
          </select>
          <select value={filterGroup} onChange={e => setFilterGroup(e.target.value)} className="w-[140px] px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px]">
            <option value="">All Groups</option>
            <option value="0-3 years">0–3 Years</option>
            <option value="3+ years">3+ Years</option>
          </select>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                {['Emp ID', 'Name', 'Manager', 'Tenure', 'Group', 'ACT', 'ADAPT', 'ALIGN', 'ANT', 'Score', 'System', 'Mgr Override', 'Skip', 'BU Head', 'Final'].map(th => (
                  <th key={th} className="text-left text-[11px] font-semibold text-[#8a8880] uppercase tracking-wider px-[10px] py-2 border-b-2 border-[#e2e0d8] whitespace-nowrap">{th}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filtered.map(e => {
                const r = ratings[e.empId];
                const sc = calcScore(r);
                const sys = systemDecision(e.empId, scope, ratings);
                const eff = effectiveStatus(e.empId, scope, ratings, mgrOverrides, skipOverrides, buOverrides);
                const ov = mgrOverrides[e.empId];
                const sk = skipOverrides[e.empId];
                const bov = buOverrides[e.empId];

                return (
                  <tr key={e.empId} className="hover:bg-[#f8f7f4]">
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[11px] text-[#8a8880]">{e.empId}</td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[13px] font-semibold">{capitalize(e.name)}</td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[12px]">{capitalize(e.managerName).split(' ')[0]}</td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-center text-[13px]">{e.tenure}y</td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
                      <Badge variant="manager" className="text-[10px]">{e.tenureGroup}</Badge>
                    </td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-center text-[13px]">{r?.act || '—'}</td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-center text-[13px]">{r?.adapt || '—'}</td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-center text-[13px]">{r?.align || '—'}</td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-center text-[13px]">{r?.anticipate || '—'}</td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-center font-semibold text-[13px]">{sc !== null ? sc.toFixed(2) : '—'}</td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]"><Badge variant={getStatusVariant(sys)}>{sys}</Badge></td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">{ov ? <Badge variant="override">{ov.decision}</Badge> : '—'}</td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">{sk ? <Badge variant={sk.decision === 'Confirmed' ? 'confirmed' : 'rejected'}>{sk.decision}</Badge> : '—'}</td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">{bov ? <Badge variant="confirmed">{bov.decision}</Badge> : '—'}</td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]"><Badge variant={getStatusVariant(eff)}>{eff}</Badge></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
