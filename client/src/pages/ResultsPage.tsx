// ResultsPage — Manager sees scored results for their team

import React from 'react';
import { useStore } from '../store';
import { calcScore, systemDecision, capitalize, formatDecisionLabel } from '../scoring';
import Badge, { getStatusVariant } from '../components/Badge';

export default function ResultsPage() {
  const { currentUser, ratings, workflowRecords } = useStore();
  if (!currentUser?.isManager) return null;

  const emps = currentUser.myEmps || [];
  const groups: Record<string, typeof emps> = { '0-3 years': [], '3+ years': [] };
  emps.forEach(e => groups[e.tenureGroup].push(e));

  return (
    <div>
      <h2 className="text-[20px] font-bold mb-4">My Team Results</h2>

      {['0-3 years', '3+ years'].map(g => {
        const list = groups[g];
        if (!list.length) return null;

        const scored = list.filter(e => calcScore(ratings[e.empId]) !== null);
        const hipos = list.filter(e => {
          const record = workflowRecords[e.empId];
          return record?.managerDecision === 'HiPo';
        });

        const sorted = [...list].sort((a, b) => (calcScore(ratings[b.empId]) || 0) - (calcScore(ratings[a.empId]) || 0));

        return (
          <div key={g} className="mb-[22px]">
            <div className="flex items-center gap-[10px] mb-[10px]">
              <h3 className="text-[15px] font-semibold">{g}</h3>
              <Badge variant="manager">{scored.length}/{list.length} rated</Badge>
              <Badge variant="hipo">{hipos.length} Top Potential</Badge>
            </div>

            {sorted.map(e => {
              const r = ratings[e.empId];
              const sc = calcScore(r);
              const record = workflowRecords[e.empId];
              const eff = record?.finalStatus || systemDecision(e.empId, list, ratings);
              const ov = record?.managerJustification ? { byName: currentUser.name } : null;
              const levelLabel = e.level?.toUpperCase().includes('LX')
                ? 'LX'
                : e.level?.toUpperCase().includes('EX')
                  ? 'EX'
                  : e.level || '—';

              const ringClass = sc !== null
                ? (sc >= 3 ? 'border-[#0F6E56] bg-[#E1F5EE] text-[#085041]' :
                   sc >= 2 ? 'border-[#BA7517] bg-[#FAEEDA] text-[#854F0B]' :
                   'border-[#d0cec5] bg-[#e2e0d8] text-[#5a5955]')
                : '';

              return (
                <div key={e.empId} className="bg-white border border-[#e2e0d8] rounded-r p-[11px] pl-[14px] flex items-center gap-[10px] mb-[7px]">
                  <div className="flex-1">
                    <div className="font-medium flex items-center gap-2">
                      <span>{capitalize(e.name)}</span>
                      <span className="px-2 py-[2px] rounded-full text-[10px] font-semibold bg-[#f0eeea] text-[#5a5955]">
                        {levelLabel}
                      </span>
                    </div>
                    <div className="text-[11px] text-[#8a8880]">{e.empId} · {levelLabel} · {e.tenureGroup} · {e.tenure} yrs</div>
                  </div>
                  {sc !== null && (
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center text-[12px] font-bold border-2 flex-shrink-0 ${ringClass}`}>
                      {sc.toFixed(2)}
                    </div>
                  )}
                  <div className="text-right">
                    <Badge variant={getStatusVariant(eff)}>{formatDecisionLabel(eff)}</Badge>
                    {ov && <div className="text-[10px] text-[#8a8880] mt-[2px]">Override by {capitalize(ov.byName || '')}</div>}
                    {sc !== null && r && (
                      <div className="text-[10px] text-[#8a8880] mt-[2px]">
                        ACT:{r.act} ADAPT:{r.adapt} ALIGN:{r.align} ANT:{r.anticipate}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}

      {emps.length === 0 && (
        <div className="text-center py-12 text-[#8a8880]">
          <div className="text-[36px] mb-[10px]">📋</div>
          <p>No ratings yet.</p>
        </div>
      )}
    </div>
  );
}
