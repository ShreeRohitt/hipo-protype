import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { WorkflowRecord } from '../types';
import { capitalize, formatDecisionLabel } from '../scoring';
import Badge from '../components/Badge';

function nid(v: unknown): string {
  return String(v == null ? '' : v).trim().replace(/\.0+$/, '').replace(/\s+/g, '');
}

function decisionVariant(decision: string) {
  if (decision === 'HiPo') return 'hipo';
  if (decision === 'Not HiPo') return 'not-hipo';
  return 'pending';
}

function levelBucket(level: string) {
  if (level?.toUpperCase().includes('LX')) return 'LX';
  if (level?.toUpperCase().includes('EX')) return 'EX';
  return '—';
}

export default function SkipPage() {
  const { currentUser, workflowRecords, saveSkipDecision } = useStore();
  if (!currentUser?.isSkip) return null;

  const mgrIds = currentUser.mgrIds || [];
  type ManagerOption = { mgrId: string; managerName: string; teamRecords: WorkflowRecord[] };

  const managerOptions = useMemo<ManagerOption[]>(() => {
    return mgrIds
      .map(mgrId => {
        const teamRecords = Object.values(workflowRecords).filter(record => nid(record.managerEmpId) === nid(mgrId));
        if (!teamRecords.length) return null;
        return {
          mgrId,
          managerName: teamRecords[0]?.managerName || mgrId,
          teamRecords,
        };
      })
      .filter((option): option is ManagerOption => !!option);
  }, [mgrIds, workflowRecords]);
  const [selectedManagerId, setSelectedManagerId] = useState('');
  const [levelFilter, setLevelFilter] = useState<'All' | 'EX' | 'LX'>('All');

  useEffect(() => {
    if (!managerOptions.length) {
      setSelectedManagerId('');
      return;
    }
    if (!managerOptions.some(option => option.mgrId === selectedManagerId)) {
      setSelectedManagerId(managerOptions[0].mgrId);
    }
  }, [managerOptions, selectedManagerId]);

  const selectedManager = managerOptions.find(option => option.mgrId === selectedManagerId) || null;

  return (
    <div>
      <h2 className="text-[20px] font-bold mb-[6px]">Skip Manager - Optional Overrides</h2>
      <p className="text-[13px] text-[#8a8880] mb-4">
        Review the full team for each mapped manager. Skip can retain, remove, or add Top Potential nominations after the manager has locked the whole team and resolved tie cases, but nothing here is mandatory.
      </p>

      {managerOptions.length > 0 && (
        <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-4 shadow-card mb-[18px]">
          <div className="flex gap-3 flex-wrap">
            <div>
              <label className="block text-[12px] font-medium text-[#5a5955] mb-2">Choose Manager</label>
              <select
                value={selectedManagerId}
                onChange={e => setSelectedManagerId(e.target.value)}
                className="w-full min-w-[260px] max-w-[360px] px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px]"
              >
                {managerOptions.map(option => (
                  <option key={option.mgrId} value={option.mgrId}>
                    {capitalize(option.managerName)}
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

      {selectedManager && (() => {
        const teamRecords = [...selectedManager.teamRecords].filter(record => levelFilter === 'All' || levelBucket(record.level) === levelFilter);
        const managerName = selectedManager.managerName;
        const teamReady = teamRecords.every(record => record.teamDecisionReady);
        const skipDone = teamRecords.filter(record => record.skipDecision).length;

        return (
          <div key={selectedManager.mgrId} className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card mb-[18px]">
            <div className="flex items-center justify-between mb-[14px]">
              <div>
                <div className="text-[15px] font-semibold">{capitalize(managerName)}'s Team</div>
                <div className="text-[12px] text-[#8a8880]">
                  {teamRecords.length} employees · {skipDone} optional override{skipDone === 1 ? '' : 's'} saved
                </div>
              </div>
              {teamReady && teamRecords.some(r => !r.skipDecision) && (
                <button
                  className="ml-auto px-3 py-1.5 text-xs font-medium rounded-lg bg-[#3366CC] text-white hover:bg-[#2952a3]"
                  onClick={async () => {
                    for (const r of teamRecords.filter(rec => !rec.skipDecision)) {
                          await saveSkipDecision(r.empId, r.managerDecision === 'HiPo' ? 'HiPo' : 'Not HiPo', '');
                    }
                  }}
                >
                  Confirm Shortlist
                </button>
              )}
              <Badge variant={teamReady && teamRecords.every(r => r.skipDecision) ? 'ok' : teamReady ? 'manager' : 'pending'}>
                {teamReady && teamRecords.every(r => r.skipDecision) ? 'Validated' : teamReady ? 'Submitted' : 'Pending'}
              </Badge>
            </div>

            {!teamReady && (
              <div className="px-[14px] py-[10px] rounded-lg bg-[#FAEEDA] text-[#854F0B] text-[13px] border border-[rgba(186,117,23,0.2)] mb-[10px]">
                Skip review opens only after the manager locks the full team and resolves every tie case.
              </div>
            )}

            {teamRecords
              .sort((a, b) => (b.score || 0) - (a.score || 0))
              .map(record => <SkipEmpRow key={record.empId} empId={record.empId} teamReady={teamReady} />)}
          </div>
        );
      })()}

      {managerOptions.length === 0 && (
        <div className="text-center py-12 text-[#8a8880]">
          <div className="text-[36px] mb-[10px]">Pending</div>
          <p>No teams in your skip scope. Check Manages_Manager_IDs in access config.</p>
        </div>
      )}
    </div>
  );
}

function SkipEmpRow({ empId, teamReady }: { empId: string; teamReady: boolean }) {
  const { workflowRecords, saveSkipDecision, removeSkipDecision } = useStore();
  const record = workflowRecords[empId];
  const [decision, setDecision] = useState<'HiPo' | 'Not HiPo'>('Not HiPo');
  const [note, setNote] = useState('');
  const [showDetail, setShowDetail] = useState(false);

  useEffect(() => {
    if (!record) return;
    if (record.skipDecision) {
      setDecision(record.skipDecision);
      setNote(record.skipJustification);
      return;
    }
    setDecision(record.managerDecision === 'HiPo' ? 'HiPo' : 'Not HiPo');
    setNote('');
  }, [record]);

  if (!record) return null;

  const changesManagerDecision = record.managerDecision !== decision;

  return (
    <div className="bg-[#f8f7f4] border border-[#e2e0d8] rounded-r p-[11px] pl-[12px] mb-[7px]">
      <div className="flex items-center gap-[10px]">
        <div className="flex-1">
          <div className="font-medium text-[13px]">{capitalize(record.name)}</div>
          <div className="text-[11px] text-[#8a8880]">
            {record.empId} · {record.tenureGroup} · Score: {record.score?.toFixed(2) || '—'}
          </div>
        </div>
          <Badge variant={decisionVariant(record.managerDecision)}>Manager: {formatDecisionLabel(record.managerDecision)}</Badge>
          {record.skipDecision ? (
            <Badge variant={decisionVariant(record.skipDecision)}>Skip: {formatDecisionLabel(record.skipDecision)}</Badge>
          ) : (
            <span className="text-[11px] text-[#8a8880]">No skip override</span>
          )}
      </div>

      <div className="mt-[8px] text-[12px] text-[#5a5955]">
        System decision: <strong>{formatDecisionLabel(record.systemDecision)}</strong>
      </div>
      {record.managerJustification && (
        <div className="mt-[6px] text-[12px] text-[#5a5955]">
          Manager justification: "{record.managerJustification}"
        </div>
      )}

      <button
        onClick={() => setShowDetail(!showDetail)}
        className="mt-[6px] text-[11px] text-[#3366CC] hover:underline cursor-pointer bg-transparent border-none p-0"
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

      <div className="mt-[9px] p-[11px] border border-dashed border-[#0F6E56] rounded-lg bg-[#E1F5EE]">
        <h4 className="text-[12px] font-semibold text-[#085041] mb-[7px]">Skip Manager Decision</h4>

        {record.skipDecision && (
          <div className="mb-[7px] px-[14px] py-[10px] rounded-lg bg-[#EAF3DE] text-[#3B6D11] text-[13px] border border-[rgba(59,109,17,0.2)] flex items-center gap-2">
            On record: <strong>{formatDecisionLabel(record.skipDecision)}</strong>
            {record.skipJustification && ` — "${record.skipJustification}"`}
            <button
              onClick={() => removeSkipDecision(record.empId, record.skipOverrideId || undefined)}
              disabled={!teamReady}
              className="ml-2 px-3 py-[5px] bg-[#FCEBEB] text-[#791F1F] border border-[rgba(163,45,45,0.2)] rounded-[6px] text-[12px] cursor-pointer hover:bg-[#A32D2D] hover:text-white transition-all disabled:opacity-50"
            >
              Remove
            </button>
          </div>
        )}

        <div className="flex gap-2 flex-wrap items-end">
          <div className="flex-1">
            <select
              value={decision}
              onChange={e => setDecision(e.target.value as 'HiPo' | 'Not HiPo')}
              disabled={!teamReady}
              className="w-full px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px] mb-[5px]"
            >
              <option value="HiPo">Mark as Top Potential</option>
              <option value="Not HiPo">Mark as Not Top Potential</option>
            </select>
            <textarea
              value={note}
              onChange={e => setNote(e.target.value)}
              disabled={!teamReady}
              placeholder={changesManagerDecision ? 'Justification required because you are changing the manager decision...' : 'Optional note if you are aligning with the manager...'}
              className="w-full px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px] resize-y min-h-[46px]"
            />
          </div>
          <button
            onClick={() => saveSkipDecision(record.empId, decision, note)}
            disabled={!teamReady}
            className="px-3 py-[5px] rounded-[6px] text-[12px] font-medium bg-[#0F6E56] text-white hover:bg-[#085041] transition-all border-none cursor-pointer disabled:opacity-50"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
