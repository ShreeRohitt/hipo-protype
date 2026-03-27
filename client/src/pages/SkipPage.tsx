// SkipPage — Skip manager reviews HiPo/Tie employees

import React, { useEffect, useState } from 'react';
import { useStore } from '../store';
import { calcScore, systemDecision, capitalize } from '../scoring';
import Badge, { getStatusVariant } from '../components/Badge';

function nid(v: unknown): string {
  return String(v == null ? '' : v).trim().replace(/\.0+$/, '').replace(/\s+/g, '');
}

export default function SkipPage() {
  const { currentUser, employees, ratings, mgrOverrides, skipOverrides, saveSkipDecision, removeSkipDecision } = useStore();
  if (!currentUser?.isSkip) return null;

  const mgrIds = currentUser.mgrIds || [];

  return (
    <div>
      <h2 className="text-[20px] font-bold mb-[6px]">Skip Manager — Review & Confirm</h2>
      <p className="text-[13px] text-[#8a8880] mb-4">
        Review HiPo lists from managers in your scope. Confirm or reject with justification.
      </p>

      {mgrIds.map(mgrId => {
        const mgrEmps = employees.filter(e => nid(e.managerEmpId) === nid(mgrId));
        const mgrUser = { name: mgrEmps[0]?.managerName || mgrId };
        if (!mgrEmps.length) return null;

        const rated = mgrEmps.filter(e => ratings[e.empId]?.locked);
        const pct = Math.round(rated.length / mgrEmps.length * 100);
        const hipos = mgrEmps.filter(e => {
          const sys = systemDecision(e.empId, mgrEmps, ratings);
          return sys === 'HiPo' || sys === 'Tie';
        });

        return (
          <div key={mgrId} className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card mb-[18px]">
            <div className="flex items-center justify-between mb-[14px]">
              <div>
                <div className="text-[15px] font-semibold">{capitalize(mgrUser?.name || mgrId)}'s Team</div>
                <div className="text-[12px] text-[#8a8880]">
                  {mgrEmps.length} employees · {pct}% rated · {hipos.length} HiPo/Tie
                </div>
              </div>
              <Badge variant={pct === 100 ? 'ok' : 'pending'}>{pct}%</Badge>
            </div>

            {pct < 100 && (
              <div className="px-[14px] py-[10px] rounded-lg bg-[#FAEEDA] text-[#854F0B] text-[13px] border border-[rgba(186,117,23,0.2)] mb-[10px] flex gap-2 items-start">
                ⚠ Rating not yet complete. All employees should be rated before confirming.
              </div>
            )}

            {mgrEmps
              .filter(e => calcScore(ratings[e.empId]) !== null)
              .sort((a, b) => (calcScore(ratings[b.empId]) || 0) - (calcScore(ratings[a.empId]) || 0))
              .map(e => (
                <SkipEmpRow key={e.empId} employee={e} mgrEmps={mgrEmps} />
              ))}
          </div>
        );
      })}

      {mgrIds.length === 0 && (
        <div className="text-center py-12 text-[#8a8880]">
          <div className="text-[36px] mb-[10px]">📋</div>
          <p>No teams in your skip scope. Check Manages_Manager_IDs in access config.</p>
        </div>
      )}
    </div>
  );
}

function SkipEmpRow({ employee, mgrEmps }: { employee: any; mgrEmps: any[] }) {
  const { ratings, mgrOverrides, skipOverrides, saveSkipDecision, removeSkipDecision } = useStore();
  const [decision, setDecision] = useState('Confirmed');
  const [note, setNote] = useState('');

  const sc = calcScore(ratings[employee.empId]);
  const sys = systemDecision(employee.empId, mgrEmps, ratings);
  const existing = skipOverrides[employee.empId];
  const showAction = sys === 'HiPo' || sys === 'Tie';

  useEffect(() => {
    if (existing) {
      setDecision(existing.decision);
      setNote(existing.justification);
      return;
    }

    setDecision('Confirmed');
    setNote('');
  }, [existing]);

  return (
    <div className="bg-[#f8f7f4] border border-[#e2e0d8] rounded-r p-[11px] pl-[12px] mb-[7px]">
      <div className="flex items-center gap-[10px]">
        <div className="flex-1">
          <div className="font-medium text-[13px]">{capitalize(employee.name)}</div>
          <div className="text-[11px] text-[#8a8880]">{employee.empId} · {employee.tenureGroup} · Score: {sc?.toFixed(2)}</div>
        </div>
        <Badge variant={getStatusVariant(sys)}>{sys}</Badge>
        {existing && (
          <Badge variant={existing.decision === 'Confirmed' ? 'confirmed' : 'rejected'}>
            {existing.decision === 'Confirmed' ? '✓ Confirmed' : '✗ Rejected'}
          </Badge>
        )}
        {mgrOverrides[employee.empId] && <Badge variant="override">Mgr override</Badge>}
      </div>

      {showAction && (
        <div className="mt-[9px] p-[11px] border border-dashed border-[#0F6E56] rounded-lg bg-[#E1F5EE]">
          <h4 className="text-[12px] font-semibold text-[#085041] mb-[7px]">🔍 Skip Manager Decision</h4>

          {existing && (
            <div className="mb-[7px] px-[14px] py-[10px] rounded-lg bg-[#EAF3DE] text-[#3B6D11] text-[13px] border border-[rgba(59,109,17,0.2)] flex items-center gap-2">
              On record: <strong>{existing.decision}</strong>
              {existing.justification && ` — "${existing.justification}"`}
              <button
                onClick={() => removeSkipDecision(employee.empId, existing.id)}
                className="ml-2 px-3 py-[5px] bg-[#FCEBEB] text-[#791F1F] border border-[rgba(163,45,45,0.2)] rounded-[6px] text-[12px] cursor-pointer hover:bg-[#A32D2D] hover:text-white transition-all"
              >
                Remove
              </button>
            </div>
          )}

          <div className="flex gap-2 flex-wrap items-end">
            <div className="flex-1">
              <select
                value={decision}
                onChange={e => setDecision(e.target.value)}
                className="w-full px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px] mb-[5px]"
              >
                <option value="Confirmed">✓ Confirm HiPo</option>
                <option value="Rejected">✗ Reject / Remove</option>
              </select>
              <textarea
                value={note}
                onChange={e => setNote(e.target.value)}
                placeholder="Justification (mandatory if rejecting)…"
                className="w-full px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px] resize-y min-h-[46px]"
              />
            </div>
            <button
              onClick={() => saveSkipDecision(employee.empId, decision, note)}
              className="px-3 py-[5px] rounded-[6px] text-[12px] font-medium bg-[#0F6E56] text-white hover:bg-[#085041] transition-all border-none cursor-pointer"
            >
              Save
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
