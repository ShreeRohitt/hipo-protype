// BuHeadPage — BU Head override table

import React, { useEffect, useState } from 'react';
import { useStore } from '../store';
import { calcScore, systemDecision, effectiveStatus, capitalize } from '../scoring';
import Badge, { getStatusVariant } from '../components/Badge';

export default function BuHeadPage() {
  const { currentUser, ratings, mgrOverrides, skipOverrides, buOverrides, saveBuOverride, removeBuOverride } = useStore();
  if (!currentUser?.isBuHead) return null;

  const scope = currentUser.buEmps || [];

  // Group by manager
  const byMgr: Record<string, typeof scope> = {};
  scope.forEach(e => {
    if (!byMgr[e.managerName]) byMgr[e.managerName] = [];
    byMgr[e.managerName].push(e);
  });

  const rated = scope.filter(e => ratings[e.empId]?.locked);
  const hipos = scope.filter(e => effectiveStatus(e.empId, scope, ratings, mgrOverrides, skipOverrides, buOverrides).startsWith('HiPo'));

  return (
    <div>
      <h2 className="text-[20px] font-bold mb-[6px]">BU Head — Override & Finalise</h2>
      <p className="text-[13px] text-[#8a8880] mb-4">Full BU view. Override any decision with mandatory justification.</p>

      {/* Stats */}
      <div className="grid grid-cols-4 gap-[14px] mb-[18px]">
        <StatCard value={`${rated.length}/${scope.length}`} label="Rated" color="var(--purple)" pct={scope.length ? rated.length / scope.length * 100 : 0} />
        <StatCard value={`${hipos.length}`} label="HiPos" color="var(--teal)" />
        <StatCard value={`${Object.keys(mgrOverrides).filter(id => scope.find(e => e.empId === id)).length}`} label="Mgr Overrides" color="var(--amber)" />
        <StatCard value={`${Object.keys(buOverrides).filter(id => scope.find(e => e.empId === id)).length}`} label="Your Overrides" color="var(--coral)" />
      </div>

      {Object.entries(byMgr).map(([mn, emps]) => (
        <div key={mn} className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card mb-4">
          <div className="flex items-center justify-between mb-[14px]">
            <div className="text-[15px] font-semibold">{capitalize(mn)}</div>
            <Badge variant="manager">{emps.length} employees</Badge>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  {['Employee', 'Tenure', 'Score', 'System', 'Mgr Override', 'Skip', 'Final', 'BU Head Override'].map(th => (
                    <th key={th} className="text-left text-[11px] font-semibold text-[#8a8880] uppercase tracking-wider px-[10px] py-2 border-b-2 border-[#e2e0d8] whitespace-nowrap">{th}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {emps.sort((a, b) => (calcScore(ratings[b.empId]) || 0) - (calcScore(ratings[a.empId]) || 0)).map(e => (
                  <BuRow key={e.empId} employee={e} scope={scope} />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      {scope.length === 0 && (
        <div className="text-center py-12 text-[#8a8880]">
          <div className="text-[36px] mb-[10px]">📋</div>
          <p>No employees in BU scope.</p>
        </div>
      )}
    </div>
  );
}

function BuRow({ employee, scope }: { employee: any; scope: any[] }) {
  const { ratings, mgrOverrides, skipOverrides, buOverrides, saveBuOverride, removeBuOverride, showToast } = useStore();
  const [decision, setDecision] = useState('');
  const [justification, setJustification] = useState('');

  const sc = calcScore(ratings[employee.empId]);
  const sys = systemDecision(employee.empId, scope, ratings);
  const ov = mgrOverrides[employee.empId];
  const sk = skipOverrides[employee.empId];
  const bov = buOverrides[employee.empId];
  const eff = effectiveStatus(employee.empId, scope, ratings, mgrOverrides, skipOverrides, buOverrides);

  useEffect(() => {
    if (bov) {
      setDecision(bov.decision);
      setJustification(bov.justification);
      return;
    }

    setDecision('');
    setJustification('');
  }, [bov]);

  const handleSave = () => {
    if (!decision) { showToast('Select a decision.', 'warn'); return; }
    if (!justification) { showToast('Justification is mandatory.', 'warn'); return; }
    saveBuOverride(employee.empId, decision, justification);
  };

  return (
    <tr className="hover:bg-[#f8f7f4]">
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[13px]">
        <strong>{capitalize(employee.name)}</strong>
        <div className="text-[10px] text-[#8a8880]">{employee.empId}</div>
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[13px]">
        {employee.tenure}y <span className="text-[10px] text-[#8a8880]">{employee.tenureGroup}</span>
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[13px] font-semibold">
        {sc !== null ? sc.toFixed(2) : '—'}
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        <Badge variant={getStatusVariant(sys)}>{sys}</Badge>
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        {ov ? (
          <>
            <Badge variant="override">{ov.decision}</Badge>
            <div className="text-[10px] text-[#8a8880]">"{(ov.justification || '').substring(0, 35)}…"</div>
          </>
        ) : '—'}
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        {sk ? <Badge variant={sk.decision === 'Confirmed' ? 'confirmed' : 'rejected'}>{sk.decision}</Badge> : '—'}
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        <Badge variant={getStatusVariant(eff)}>{eff}</Badge>
      </td>
      <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
        {sys === 'Pending' ? (
          <span className="text-[11px] text-[#8a8880]">Not rated</span>
        ) : (
          <div className="min-w-[210px]">
            {bov && <div className="text-[11px] text-[#085041] mb-[3px]">✓ {bov.decision}</div>}
            <select
              value={decision}
              onChange={e => setDecision(e.target.value)}
              className="w-full px-2 py-[5px] border border-[#d0cec5] rounded-md text-[12px] mb-[3px]"
            >
              <option value="">— No override —</option>
              <option value="HiPo">Mark as HiPo</option>
              <option value="Not HiPo">Remove from HiPo</option>
            </select>
            <textarea
              value={justification}
              onChange={e => setJustification(e.target.value)}
              placeholder="Mandatory justification…"
              className="w-full px-2 py-[5px] border border-[#d0cec5] rounded-md text-[12px] min-h-[40px] resize-y"
            />
            <div className="flex gap-1 mt-[3px]">
              <button
                onClick={handleSave}
                className="px-3 py-[5px] rounded-[6px] text-[12px] font-medium bg-[#0F6E56] text-white hover:bg-[#085041] transition-all border-none cursor-pointer"
              >
                Save
              </button>
              {bov && (
                <button
                  onClick={() => removeBuOverride(employee.empId, bov.id)}
                  className="px-3 py-[5px] bg-[#FCEBEB] text-[#791F1F] border border-[rgba(163,45,45,0.2)] rounded-[6px] text-[12px] cursor-pointer hover:bg-[#A32D2D] hover:text-white transition-all"
                >
                  Remove
                </button>
              )}
            </div>
          </div>
        )}
      </td>
    </tr>
  );
}

function StatCard({ value, label, color, pct }: { value: string; label: string; color: string; pct?: number }) {
  return (
    <div className="bg-white border border-[#e2e0d8] rounded-r p-4">
      <div className="text-[26px] font-bold leading-none" style={{ color }}>{value}</div>
      <div className="text-[11px] text-[#8a8880] mt-1">{label}</div>
      {pct !== undefined && (
        <div className="h-[6px] bg-[#e2e0d8] rounded-[3px] overflow-hidden mt-2">
          <div className="h-full rounded-[3px] transition-all duration-500" style={{ width: `${pct}%`, background: color }} />
        </div>
      )}
    </div>
  );
}
