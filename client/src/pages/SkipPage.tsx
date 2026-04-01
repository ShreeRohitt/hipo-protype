import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { WorkflowRecord } from '../types';
import { capitalize, formatDecisionLabel } from '../scoring';
import Badge from '../components/Badge';

type ReviewDraft = {
  keepManagerDecision: boolean;
  decision: 'HiPo' | 'Not HiPo';
  note: string;
};

function nid(v: unknown): string {
  return String(v == null ? '' : v).trim().replace(/\.0+$/, '').replace(/\s+/g, '');
}

function decisionVariant(decision: string) {
  if (decision === 'HiPo') return 'hipo';
  if (decision === 'Not HiPo') return 'not-hipo';
  return 'pending';
}

function formatReviewDecisionLabel(decision: string): string {
  if (decision === 'Not HiPo') return 'Developing';
  return formatDecisionLabel(decision);
}

function levelBucket(level: string) {
  if (level?.toUpperCase().includes('LX')) return 'LX';
  if (level?.toUpperCase().includes('EX')) return 'EX';
  return '—';
}

function thresholdPct(level: 'EX' | 'LX') {
  return level === 'LX' ? 0.6 : 0.5;
}

function getCurrentSkipDecision(record: WorkflowRecord) {
  return record.skipDecision || record.managerDecision;
}

function getManagerDecision(record: WorkflowRecord): 'HiPo' | 'Not HiPo' {
  return record.managerDecision === 'HiPo' || record.managerDecision === 'Tie' ? 'HiPo' : 'Not HiPo';
}

function getThresholdTile(records: WorkflowRecord[], level: 'EX' | 'LX') {
  const poolLabels = level === 'LX' ? ['All LX employees'] : ['0-3 years', '3+ years'];
  const pools = poolLabels.map(label => {
    const eligible = records.filter(record =>
      levelBucket(record.level) === level && (level === 'LX' || record.tenureGroup === label)
    );
    const allowed = eligible.length ? Math.max(1, Math.ceil(eligible.length * thresholdPct(level))) : 0;
    const selected = eligible.filter(record => {
      const currentDecision = getCurrentSkipDecision(record);
      return currentDecision === 'HiPo' || currentDecision === 'Tie';
    }).length;
    return {
      label,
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

function buildDraft(record: WorkflowRecord): ReviewDraft {
  const managerDecision = getManagerDecision(record);
  if (record.skipDecision) {
    return {
      keepManagerDecision: record.skipDecision === managerDecision,
      decision: record.skipDecision,
      note: record.skipJustification || '',
    };
  }
  return {
    keepManagerDecision: true,
    decision: managerDecision,
    note: '',
  };
}

export default function SkipPage() {
  const { currentUser, workflowRecords, saveSkipDecision, showToast } = useStore();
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
  const [reviewDrafts, setReviewDrafts] = useState<Record<string, ReviewDraft>>({});
  const [savingTeam, setSavingTeam] = useState(false);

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

  useEffect(() => {
    if (!selectedManager) {
      setReviewDrafts({});
      return;
    }
    const nextDrafts: Record<string, ReviewDraft> = {};
    for (const record of selectedManager.teamRecords) {
      nextDrafts[record.empId] = buildDraft(record);
    }
    setReviewDrafts(nextDrafts);
  }, [selectedManager]);

  const pageScopeRecords = useMemo(
    () => managerOptions.flatMap(option => option.teamRecords).filter((record, index, arr) => arr.findIndex(item => item.empId === record.empId) === index),
    [managerOptions]
  );
  const pageExTile = getThresholdTile(pageScopeRecords, 'EX');
  const pageLxTile = getThresholdTile(pageScopeRecords, 'LX');

  const updateDraft = (empId: string, updater: (draft: ReviewDraft) => ReviewDraft) => {
    setReviewDrafts(current => ({
      ...current,
      [empId]: updater(current[empId]),
    }));
  };

  const saveSelectedManagerTeam = async () => {
    if (!selectedManager) return;
    const allTeamRecords = selectedManager.teamRecords;
    const teamReady = allTeamRecords.every(record => record.teamDecisionReady);
    if (!teamReady) {
      showToast('Skip review opens only after the manager locks the full team.', 'warn');
      return;
    }

    for (const record of allTeamRecords) {
      const draft = reviewDrafts[record.empId] || buildDraft(record);
      const managerDecision = getManagerDecision(record);
      const effectiveDecision = draft.keepManagerDecision ? managerDecision : draft.decision;
      const changesManagerDecision = effectiveDecision !== managerDecision;
      if (changesManagerDecision && !draft.note.trim()) {
        showToast(`Justification is required when changing ${capitalize(record.name)}'s manager decision.`, 'warn');
        return;
      }
    }

    setSavingTeam(true);
    try {
      for (const record of allTeamRecords) {
        const draft = reviewDrafts[record.empId] || buildDraft(record);
        const managerDecision = getManagerDecision(record);
        const effectiveDecision = draft.keepManagerDecision ? managerDecision : draft.decision;
        await saveSkipDecision(record.empId, effectiveDecision, draft.keepManagerDecision ? '' : draft.note);
      }
      showToast(`Saved skip review for ${capitalize(selectedManager.managerName)}'s team.`);
    } finally {
      setSavingTeam(false);
    }
  };

  return (
    <div>
      <h2 className="text-[20px] font-bold mb-[6px]">Skip Manager - Review & Finalize</h2>
      <p className="text-[13px] text-[#8a8880] mb-4">
        Review the full team for each mapped manager. Keep the manager decision where it is right, and only untick to override where calibration is needed.
      </p>

      <div className="px-[14px] py-[10px] rounded-lg bg-[#E7F2FD] text-[#1F4E79] text-[13px] border border-[rgba(51,102,204,0.15)] mb-[14px] flex gap-2 items-start">
        <span>i</span>
        <div>
          Choose a manager, review that team, and save the full team together. The top tiles show whether the full skip scope is above the EX or LX threshold.
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-[18px]">
        <StatCard value={`${pageScopeRecords.length}`} label="Employees in Scope" detail="All managers under skip review" tone="neutral" />
        {[pageExTile, pageLxTile].filter(tile => tile.total > 0).map(tile => (
          <StatCard
            key={`page-${tile.level}`}
            value={`${tile.pools.reduce((sum, pool) => sum + pool.selected, 0)}/${tile.pools.reduce((sum, pool) => sum + pool.allowed, 0)}`}
            label={`${tile.level} Top Potential`}
            detail={tile.level === 'LX' ? 'All LX employees' : tile.pools.map(pool => `${pool.label}: ${pool.selected}/${pool.allowed}`).join(' · ')}
            tone={tile.overboard ? 'warn' : 'ok'}
          />
        ))}
      </div>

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
        const allTeamRecords = [...selectedManager.teamRecords];
        const teamRecords = allTeamRecords.filter(record => levelFilter === 'All' || levelBucket(record.level) === levelFilter);
        const managerName = selectedManager.managerName;
        const teamReady = allTeamRecords.every(record => record.teamDecisionReady);
        const skipDone = allTeamRecords.filter(record => record.skipDecision).length;
        const managerExTile = getThresholdTile(allTeamRecords, 'EX');
        const managerLxTile = getThresholdTile(allTeamRecords, 'LX');

        return (
          <div key={selectedManager.mgrId} className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card mb-[18px]">
            <div className="flex items-center justify-between mb-[14px] gap-4 flex-wrap">
              <div>
                <div className="text-[15px] font-semibold">{capitalize(managerName)}'s Team</div>
                <div className="text-[12px] text-[#8a8880]">
                  {allTeamRecords.length} employees · {skipDone} review action{skipDone === 1 ? '' : 's'} saved
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={teamReady && allTeamRecords.every(r => r.skipDecision) ? 'ok' : teamReady ? 'manager' : 'pending'}>
                  {teamReady && allTeamRecords.every(r => r.skipDecision) ? 'Validated' : teamReady ? 'Ready to Save' : 'Pending'}
                </Badge>
                <button
                  onClick={saveSelectedManagerTeam}
                  disabled={!teamReady || savingTeam}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0F6E56] text-white hover:bg-[#085041] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {savingTeam ? 'Saving...' : 'Save Team Review'}
                </button>
              </div>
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

            <div className="px-[14px] py-[10px] rounded-lg bg-[#FAEEDA] text-[#854F0B] text-[13px] border border-[rgba(186,117,23,0.2)] mb-[14px] flex gap-2 items-start">
              <span>⚠</span>
              <div>Final decision is subject to calibration with BU Head.</div>
            </div>

            {!teamReady && (
              <div className="px-[14px] py-[10px] rounded-lg bg-[#FAEEDA] text-[#854F0B] text-[13px] border border-[rgba(186,117,23,0.2)] mb-[10px]">
                Skip review opens only after the manager locks the full team.
              </div>
            )}

            {teamRecords
              .sort((a, b) => (b.score || 0) - (a.score || 0))
              .map(record => (
                <SkipEmpRow
                  key={record.empId}
                  record={record}
                  draft={reviewDrafts[record.empId] || buildDraft(record)}
                  teamReady={teamReady}
                  onChange={nextDraft => updateDraft(record.empId, () => nextDraft)}
                />
              ))}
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

function StatCard({
  value,
  label,
  detail,
  tone,
}: {
  value: string;
  label: string;
  detail: string;
  tone: 'neutral' | 'ok' | 'warn';
}) {
  const toneClass =
    tone === 'warn'
      ? 'bg-[#FAEEDA] border-[rgba(186,117,23,0.25)] text-[#854F0B]'
      : tone === 'ok'
        ? 'bg-[#EAF3DE] border-[rgba(59,109,17,0.2)] text-[#3B6D11]'
        : 'bg-[#f8f7f4] border-[#e2e0d8] text-[#3a3935]';

  return (
    <div className={`rounded-lg border p-4 ${toneClass}`}>
      <div className="text-[22px] font-bold leading-none">{value}</div>
      <div className="text-[12px] font-semibold mt-1">{label}</div>
      <div className="text-[11px] mt-1 opacity-80">{detail}</div>
    </div>
  );
}

function SkipEmpRow({
  record,
  draft,
  teamReady,
  onChange,
}: {
  record: WorkflowRecord;
  draft: ReviewDraft;
  teamReady: boolean;
  onChange: (draft: ReviewDraft) => void;
}) {
  const [showDetail, setShowDetail] = useState(false);
  const managerDecision = getManagerDecision(record);

  return (
    <div className="bg-[#f8f7f4] border border-[#e2e0d8] rounded-r p-[11px] pl-[12px] mb-[7px]">
      <div className="flex items-center gap-[10px]">
        <div className="flex-1">
          <div className="font-medium text-[13px]">{capitalize(record.name)}</div>
          <div className="text-[11px] text-[#8a8880]">
            {record.empId}
            {levelBucket(record.level) === 'EX' ? ` · ${record.tenureGroup}` : ''}
            {` · Score: ${record.score?.toFixed(2) || '—'}`}
          </div>
        </div>
        <Badge variant={decisionVariant(record.managerDecision)}>Manager: {formatReviewDecisionLabel(record.managerDecision)}</Badge>
        {record.skipDecision ? (
          <Badge variant={decisionVariant(record.skipDecision)}>Skip: {formatReviewDecisionLabel(record.skipDecision)}</Badge>
        ) : (
          <span className="text-[11px] text-[#8a8880]">No skip review saved</span>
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
        <h4 className="text-[12px] font-semibold text-[#085041] mb-[7px]">Skip Manager Review</h4>

        <label className="flex items-center gap-2 text-[12px] text-[#085041] font-medium mb-[8px]">
          <input
            type="checkbox"
            checked={draft.keepManagerDecision}
            disabled={!teamReady}
            onChange={e => {
              const checked = e.target.checked;
              onChange({
                keepManagerDecision: checked,
                decision: checked ? managerDecision : draft.decision,
                note: checked ? '' : draft.note,
              });
            }}
            className="accent-[#0F6E56]"
          />
          Mark reviewed and go with the manager's decision
        </label>

        {!draft.keepManagerDecision && (
          <div className="flex gap-2 flex-wrap items-end">
            <div className="flex-1">
              <select
                value={draft.decision}
                onChange={e => onChange({ ...draft, decision: e.target.value as 'HiPo' | 'Not HiPo' })}
                disabled={!teamReady}
                className="w-full px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px] mb-[5px]"
              >
                <option value="HiPo">Mark as Top Potential</option>
                <option value="Not HiPo">Mark as Developing</option>
              </select>
              <textarea
                value={draft.note}
                onChange={e => onChange({ ...draft, note: e.target.value })}
                disabled={!teamReady}
                placeholder="Justification required because you are changing the manager decision..."
                className="w-full px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px] resize-y min-h-[46px]"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
