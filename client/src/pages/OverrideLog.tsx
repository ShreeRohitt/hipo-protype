// OverrideLog — Audit trail table

import React from 'react';
import { useStore } from '../store';
import { capitalize, formatDecisionLabel } from '../scoring';
import Badge from '../components/Badge';

const roleBadgeVariant: Record<string, string> = {
  Manager: 'manager',
  Skip_Manager: 'skip',
  'Skip Manager': 'skip',
  BU_Head: 'buhead',
  'BU Head': 'buhead',
  BUHR: 'buhr',
};

export default function OverrideLog() {
  const { auditLog } = useStore();

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-[20px] font-bold">Override & Audit Log</h2>
        {auditLog.length > 0 && (
          <button
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#e2e0d8] bg-white text-[#3a3935] hover:bg-[#f8f7f4]"
            onClick={() => {
              const headers = ['Time', 'User', 'Role', 'Action', 'Employee', 'Employee ID', 'Original Decision', 'New Decision', 'Detail'];
              const rows = [...auditLog].reverse().map(e => [
                e.createdAt, e.byName || '', e.byRole || '', formatDecisionLabel(e.action),
                e.targetEmpName || '', e.targetEmpId || '', formatDecisionLabel(e.originalDecision || ''), formatDecisionLabel(e.newDecision || ''), formatDecisionLabel(e.detail || ''),
              ]);
              const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
              const blob = new Blob([csv], { type: 'text/csv' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `top_potential_audit_log_${new Date().toISOString().slice(0, 10)}.csv`;
              a.click();
              URL.revokeObjectURL(url);
            }}
          >
            Export CSV
          </button>
        )}
      </div>

      <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
        {auditLog.length === 0 ? (
          <div className="text-center py-12 text-[#8a8880]">
            <div className="text-[36px] mb-[10px]">📋</div>
            <p>No actions recorded yet.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  {['Time', 'User', 'Role', 'Action', 'Employee', 'Detail'].map(th => (
                    <th key={th} className="text-left text-[11px] font-semibold text-[#8a8880] uppercase tracking-wider px-[10px] py-2 border-b-2 border-[#e2e0d8] whitespace-nowrap">{th}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...auditLog].reverse().map((entry, i) => (
                  <tr key={i} className="hover:bg-[#f8f7f4]">
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[11px] text-[#8a8880] whitespace-nowrap">
                      {entry.createdAt}
                    </td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[12px]">
                      {capitalize(entry.byName || '')}
                    </td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8]">
                      <Badge variant={roleBadgeVariant[entry.byRole || ''] || 'pending'}>
                        {(entry.byRole || '').replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[12px]">
                      {formatDecisionLabel(entry.action)}
                    </td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[12px]">
                      {capitalize(entry.targetEmpName || '')}
                      <div className="text-[10px] text-[#8a8880]">{entry.targetEmpId}</div>
                    </td>
                    <td className="px-[10px] py-[9px] border-b border-[#e2e0d8] text-[12px] max-w-[250px] break-words">
                      {formatDecisionLabel(entry.detail)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
