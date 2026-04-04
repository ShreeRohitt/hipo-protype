import React, { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { WorkflowRecord, CompetencyKey } from '../types';
import { capitalize, decisionScoreRingClass, formatLevelLabel, formatTalentBandLabel } from '../scoring';
import { COMPETENCIES, COMPETENCY_KEYS, BARS } from '../constants';
import Badge from '../components/Badge';

type ScoreDraft = {
  act: number;
  adapt: number;
  align: number;
  anticipate: number;
};

const PILL_COLORS: Record<CompetencyKey, { fill: string; light: string; text: string }> = {
  ACT: { fill: '#534AB7', light: '#EEEDFE', text: '#3C3489' },
  ADAPT: { fill: '#0F6E56', light: '#E1F5EE', text: '#085041' },
  ALIGN: { fill: '#BA7517', light: '#FAEEDA', text: '#854F0B' },
  ANTICIPATE: { fill: '#993C1D', light: '#FAECE7', text: '#712B13' },
};

function nid(v: unknown): string {
  return String(v == null ? '' : v).trim().replace(/\.0+$/, '').replace(/\s+/g, '');
}

function levelBucket(level: string) {
  if (level?.toUpperCase().includes('LX')) return 'LX';
  if (level?.toUpperCase().includes('EX')) return 'EX';
  return '-';
}

function thresholdPct(level: 'EX' | 'LX') {
  return level === 'LX' ? 0.6 : 0.5;
}

function calcDraftScore(draft: ScoreDraft) {
  const raw = draft.act * 0.2 + draft.adapt * 0.3 + draft.align * 0.3 + draft.anticipate * 0.2;
  return Math.round(raw * 100) / 100;
}

function getThresholdSummary(records: WorkflowRecord[], level: 'EX' | 'LX') {
  const pool = records.filter(record => levelBucket(record.level) === level);
  const allowed = pool.length ? Math.max(1, Math.ceil(pool.length * thresholdPct(level))) : 0;
  const selected = pool.filter(record => record.skipDecision === 'HiPo').length;
  return {
    total: pool.length,
    allowed,
    selected,
  };
}

function buildDraft(record: WorkflowRecord): ScoreDraft {
  return {
    act: record.act ?? 1,
    adapt: record.adapt ?? 1,
    align: record.align ?? 1,
    anticipate: record.anticipate ?? 1,
  };
}

export default function SkipPage() {
  const { currentUser, workflowRecords, ratings, saveSkipReviewScores, showToast } = useStore();
  if (!currentUser?.isSkip) return null;

  type ManagerOption = { mgrId: string; managerName: string; teamRecords: WorkflowRecord[] };
  const managerOptions = useMemo<ManagerOption[]>(() => {
    return (currentUser.mgrIds || [])
      .map(mgrId => {
        const teamRecords = Object.values(workflowRecords).filter(record => nid(record.managerEmpId) === nid(mgrId));
        if (!teamRecords.length) return null;
        return { mgrId, managerName: teamRecords[0]?.managerName || mgrId, teamRecords };
      })
      .filter((option): option is ManagerOption => !!option);
  }, [currentUser.mgrIds, workflowRecords]);

  const [selectedManagerId, setSelectedManagerId] = useState('');
  const [levelFilter, setLevelFilter] = useState<'All' | 'EX' | 'LX'>('All');
  const [teamDrafts, setTeamDrafts] = useState<Record<string, Record<string, ScoreDraft>>>({});
  const [savingTeam, setSavingTeam] = useState(false);
  const [showFinalizeReview, setShowFinalizeReview] = useState(false);

  useEffect(() => {
    if (!managerOptions.length) {
      setSelectedManagerId('');
      return;
    }
    if (!managerOptions.some(option => option.mgrId === selectedManagerId)) {
      setSelectedManagerId(managerOptions[0].mgrId);
    }
  }, [managerOptions, selectedManagerId]);

  useEffect(() => {
    setTeamDrafts(current => {
      const next = { ...current };
      for (const option of managerOptions) {
        if (!next[option.mgrId]) {
          next[option.mgrId] = Object.fromEntries(option.teamRecords.map(record => [record.empId, buildDraft(record)]));
        } else {
          const managerDrafts = { ...next[option.mgrId] };
          for (const record of option.teamRecords) {
            if (!managerDrafts[record.empId]) {
              managerDrafts[record.empId] = buildDraft(record);
            }
          }
          next[option.mgrId] = managerDrafts;
        }
      }
      return next;
    });
  }, [managerOptions]);

  const selectedManager = managerOptions.find(option => option.mgrId === selectedManagerId) || null;
  const pageScopeRecords = useMemo(
    () => managerOptions.flatMap(option => option.teamRecords).filter((record, index, arr) => arr.findIndex(item => item.empId === record.empId) === index),
    [managerOptions]
  );
  const pageEx = getThresholdSummary(pageScopeRecords, 'EX');
  const pageLx = getThresholdSummary(pageScopeRecords, 'LX');

  const updateDraft = (managerId: string, empId: string, key: keyof ScoreDraft, value: number) => {
    setTeamDrafts(current => ({
      ...current,
      [managerId]: {
        ...(current[managerId] || {}),
        [empId]: {
          ...(current[managerId]?.[empId] || { act: 1, adapt: 1, align: 1, anticipate: 1 }),
          [key]: value,
        },
      },
    }));
  };

  const openFinalizeReview = () => {
    if (!selectedManager) return;
    const teamReady = selectedManager.teamRecords.every(record => record.teamDecisionReady);
    if (!teamReady) {
      showToast('Skip review opens only after the manager locks the full team.', 'warn');
      return;
    }
    setShowFinalizeReview(true);
  };

  const finalizeSelectedManagerTeam = async () => {
    if (!selectedManager) return;
    const drafts = teamDrafts[selectedManager.mgrId] || {};
    setSavingTeam(true);
    try {
      await saveSkipReviewScores(
        selectedManager.mgrId,
        selectedManager.teamRecords.map(record => {
          const draft = drafts[record.empId] || buildDraft(record);
          return {
            empId: record.empId,
            act: draft.act,
            adapt: draft.adapt,
            align: draft.align,
            anticipate: draft.anticipate,
          };
        })
      );
      setShowFinalizeReview(false);
    } finally {
      setSavingTeam(false);
    }
  };

  const finalizeReviewRows = useMemo(() => {
    if (!selectedManager) return [];
    const drafts = teamDrafts[selectedManager.mgrId] || {};
    const groupOrder = (record: WorkflowRecord) => {
      const level = levelBucket(record.level);
      if (level === 'EX') {
        return record.tenureGroup === '0-3 years' ? 0 : 1;
      }
      return 2;
    };

    return [...selectedManager.teamRecords]
      .map(record => {
        const draft = drafts[record.empId] || buildDraft(record);
        return {
          ...record,
          draft,
          calibratedScore: calcDraftScore(draft),
        };
      })
      .sort((a, b) => {
        const order = groupOrder(a) - groupOrder(b);
        if (order !== 0) return order;
        return b.calibratedScore - a.calibratedScore;
      });
  }, [selectedManager, teamDrafts]);

  return (
    <div>
      <h2 className="text-[20px] font-bold mb-[6px]">Review & Finalize</h2>
      <p className="text-[13px] text-[#8a8880] mb-4">
        Review manager's assessment for your skip level employees, in case you wish to make changes, kindly re assess scores given by managers on the below questions and submit
      </p>

      <div className="px-[14px] py-[10px] rounded-lg bg-[#E7F2FD] text-[#1F4E79] text-[13px] border border-[rgba(51,102,204,0.15)] mb-[14px] flex gap-2 items-start">
        <span>i</span>
        <div>
          Select a manager, adjust scores where needed, and save the full team together, BU Head will see the Top Potential shortlist from these calibrated scores
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-[18px]">
        <StatCard value={`${pageScopeRecords.length}`} label="Employees in Scope" detail="All employees under skip review" tone="neutral" />
        <StatCard value={`${pageEx.selected}/${pageEx.allowed || 0}`} label="EX Threshold" detail={`${pageEx.total} EX employees in scope`} tone="ok" />
        <StatCard value={`${pageLx.selected}/${pageLx.allowed || 0}`} label="LX Threshold" detail={`${pageLx.total} LX employees in scope`} tone="ok" />
      </div>

      {managerOptions.length > 0 && (
        <div className="bg-white border border-[#e2e0d8] rounded-r-lg p-4 shadow-card mb-[18px]">
          <div className="flex gap-3 flex-wrap">
            <div>
              <label className="block text-[12px] font-medium text-[#5a5955] mb-2">Select Manager</label>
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
        const allTeamRecords = [...selectedManager.teamRecords].sort((a, b) => (b.score || 0) - (a.score || 0));
        const teamRecords = allTeamRecords.filter(record => levelFilter === 'All' || levelBucket(record.level) === levelFilter);
        const teamReady = allTeamRecords.every(record => record.teamDecisionReady);
        const managerEx = getThresholdSummary(allTeamRecords, 'EX');
        const managerLx = getThresholdSummary(allTeamRecords, 'LX');
        const drafts = teamDrafts[selectedManager.mgrId] || {};

        return (
          <div key={selectedManager.mgrId} className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card mb-[18px]">
            <div className="flex items-center justify-between mb-[14px] gap-4 flex-wrap">
              <div>
                <div className="text-[15px] font-semibold">{capitalize(selectedManager.managerName)}'s Team</div>
                <div className="text-[12px] text-[#8a8880]">
                  {allTeamRecords.length} employees · save calibrated scores once the team looks right
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={teamReady ? 'manager' : 'pending'}>{teamReady ? 'Ready to Save' : 'Pending'}</Badge>
                <button
                  onClick={openFinalizeReview}
                  disabled={!teamReady || savingTeam}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#0F6E56] text-white hover:bg-[#085041] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Review Rank Order
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-[14px]">
              <SummaryCard value={`${managerEx.selected}/${managerEx.allowed || 0}`} label="EX Manager Threshold" detail={`${managerEx.total} EX employees`} />
              <SummaryCard value={`${managerLx.selected}/${managerLx.allowed || 0}`} label="LX Manager Threshold" detail={`${managerLx.total} LX employees`} />
            </div>

            <div className="px-[14px] py-[10px] rounded-lg bg-[#FAEEDA] text-[#854F0B] text-[13px] border border-[rgba(186,117,23,0.2)] mb-[14px] flex gap-2 items-start">
              <span>⚠</span>
              <div>Final decision is subject to calibration with BU Head.</div>
            </div>

            {!teamReady && (
              <div className="px-[14px] py-[10px] rounded-lg bg-[#FAEEDA] text-[#854F0B] text-[13px] border border-[rgba(186,117,23,0.2)] mb-[10px]">
                Skip review opens only after the manager locks the full team
              </div>
            )}

            {teamRecords.map(record => (
              <SkipScoreRow
                key={record.empId}
                record={record}
                draft={drafts[record.empId] || buildDraft(record)}
                managerScore={ratings[record.empId]?.score ?? null}
                onChange={(key, value) => updateDraft(selectedManager.mgrId, record.empId, key, value)}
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

      {showFinalizeReview && selectedManager && (
        <div className="fixed inset-0 bg-[rgba(15,23,42,0.45)] z-[2000] flex items-center justify-center px-6">
          <div className="w-full max-w-[820px] bg-white border border-[#e2e0d8] rounded-[22px] shadow-2xl p-6">
            <h3 className="text-[18px] font-semibold mb-2">Review & Finalize</h3>
            <p className="text-[13px] text-[#8a8880] mb-4">
              Review the rank order for {capitalize(selectedManager.managerName)}'s team below, then finalize the skip assessment
            </p>

            <div className="max-h-[55vh] overflow-y-auto border border-[#e2e0d8] rounded-[16px]">
              <div className="grid grid-cols-[58px_minmax(0,1.6fr)_90px_1fr] gap-3 px-4 py-3 bg-[#f8f7f4] text-[11px] font-semibold uppercase tracking-wide text-[#8a8880] border-b border-[#e2e0d8]">
                <div>Rank</div>
                <div>Employee</div>
                <div>Score</div>
                <div>Assessment</div>
              </div>
              {finalizeReviewRows.map((record, index) => {
                const level = levelBucket(record.level);
                return (
                  <div
                    key={record.empId}
                    className="grid grid-cols-[58px_minmax(0,1.6fr)_90px_1fr] gap-3 px-4 py-3 border-b border-[#f0ede8] last:border-b-0 items-center"
                  >
                    <div className="text-[14px] font-semibold text-[#5a5955]">{index + 1}.</div>
                    <div>
                      <div className="text-[13px] font-medium text-[#1a1a18]">{capitalize(record.name)}</div>
                      <div className="text-[11px] text-[#8a8880]">
                        {record.empId} · {formatLevelLabel(record.level || '')}
                        {level === 'EX' ? ` · ${formatTalentBandLabel(record.tenureGroup)}` : ''}
                      </div>
                    </div>
                    <div className="text-[13px] font-semibold text-[#1a1a18]">{record.calibratedScore.toFixed(2)}</div>
                    <div className="text-[11px] text-[#5a5955]">
                      ACT:{record.draft.act} ADAPT:{record.draft.adapt} ALIGN:{record.draft.align} ANT:{record.draft.anticipate}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setShowFinalizeReview(false)}
                disabled={savingTeam}
                className="inline-flex items-center gap-[6px] px-[18px] py-[9px] rounded-lg text-[13px] font-medium bg-white text-[#5a5955] border border-[#d0cec5] hover:border-[#0F6E56] hover:text-[#0F6E56] transition-all cursor-pointer disabled:opacity-50"
              >
                Back to Edit
              </button>
              <button
                onClick={finalizeSelectedManagerTeam}
                disabled={savingTeam}
                className="inline-flex items-center gap-[6px] px-[18px] py-[9px] rounded-lg text-[13px] font-medium bg-[#0F6E56] text-white hover:bg-[#085041] disabled:opacity-50 transition-all border-none cursor-pointer"
              >
                {savingTeam ? 'Finalizing...' : 'Finalize Review'}
              </button>
            </div>
          </div>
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

function SummaryCard({ value, label, detail }: { value: string; label: string; detail: string }) {
  return (
    <div className="rounded-lg border p-4 bg-[#EAF3DE] border-[rgba(59,109,17,0.2)] text-[#3B6D11]">
      <div className="text-[12px] font-semibold uppercase tracking-wide mb-1">{label}</div>
      <div className="text-[22px] font-bold leading-none">{value}</div>
      <div className="text-[11px] mt-1 opacity-80">{detail}</div>
    </div>
  );
}

function SkipScoreRow({
  record,
  draft,
  managerScore,
  onChange,
}: {
  record: WorkflowRecord;
  draft: ScoreDraft;
  managerScore: number | null;
  onChange: (key: keyof ScoreDraft, value: number) => void;
}) {
  const [showDetail, setShowDetail] = useState(false);
  const [hoveredPill, setHoveredPill] = useState<{ key: CompetencyKey; level: number } | null>(null);
  const calibratedScore = calcDraftScore(draft);
  const ringClass = decisionScoreRingClass(record.skipDecision || record.managerDecision || record.systemDecision);
  const competencyKeyMap: Record<CompetencyKey, keyof ScoreDraft> = {
    ACT: 'act',
    ADAPT: 'adapt',
    ALIGN: 'align',
    ANTICIPATE: 'anticipate',
  };

  return (
    <div className="bg-[#f8f7f4] border border-[#e2e0d8] rounded-r p-[11px] pl-[12px] mb-[7px]">
      <div className="flex items-center gap-[10px]">
        <div className="flex-1">
          <div className="font-medium text-[13px]">{capitalize(record.name)}</div>
          <div className="text-[11px] text-[#8a8880]">
            {record.empId} · {formatLevelLabel(record.level || '')}
            {levelBucket(record.level) === 'EX' ? ` · ${formatTalentBandLabel(record.tenureGroup)}` : ''}
            {managerScore !== null ? ` · Manager score: ${managerScore.toFixed(2)}` : ''}
          </div>
        </div>
        <div className={`w-10 h-10 rounded-full flex items-center justify-center text-[12px] font-bold border-2 flex-shrink-0 ${ringClass}`}>
          {calibratedScore.toFixed(2)}
        </div>
      </div>

      <button
        onClick={() => setShowDetail(!showDetail)}
        className="mt-[6px] text-[11px] text-[#3366CC] hover:underline cursor-pointer bg-transparent border-none p-0"
      >
        {showDetail ? '▾ Hide competencies' : '▸ Calibrate competencies'}
      </button>
      {showDetail && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mt-3 pt-3 border-t border-[#e2e0d8]">
          {COMPETENCY_KEYS.map(key => {
            const draftKey = competencyKeyMap[key];
            const colors = PILL_COLORS[key];
            return (
              <div key={key}>
                <div className="text-[10px] text-[#8a8884] uppercase mb-2">{key}</div>
                <div className="flex gap-2">
                  {[1, 2, 3, 4].map(value => (
                    <div key={value} className="relative">
                      <button
                        type="button"
                        onClick={() => onChange(draftKey, value)}
                        onMouseEnter={() => setHoveredPill({ key, level: value })}
                        onMouseLeave={() => setHoveredPill(null)}
                        className="rating-pill"
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: '50%',
                          border: `2px solid ${draft[draftKey] === value ? colors.fill : '#d0cec5'}`,
                          background: draft[draftKey] === value ? colors.fill : 'white',
                          color: draft[draftKey] === value ? 'white' : '#5a5955',
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: 'pointer',
                          transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                          transform: hoveredPill?.key === key && hoveredPill?.level === value ? 'scale(1.15)' : 'scale(1)',
                          boxShadow:
                            draft[draftKey] === value
                              ? `0 2px 8px ${colors.fill}40`
                              : hoveredPill?.key === key && hoveredPill?.level === value
                                ? '0 2px 8px rgba(0,0,0,0.12)'
                                : 'none',
                        }}
                      >
                        {value}
                      </button>

                      {hoveredPill?.key === key && hoveredPill?.level === value && (
                        <div
                          className="rating-tooltip"
                          style={{
                            position: 'absolute',
                            bottom: 'calc(100% + 8px)',
                            left: 0,
                            transform: 'translateX(0)',
                            background: '#1a1a18',
                            color: 'white',
                            padding: '8px 12px',
                            borderRadius: 8,
                            fontSize: 11,
                            lineHeight: 1.45,
                            width: 220,
                            zIndex: 50,
                            boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
                            pointerEvents: 'none',
                          }}
                        >
                          <div style={{ fontWeight: 700, marginBottom: 3, color: colors.light }}>
                            {value} — {BARS[key][value as 1 | 2 | 3 | 4].label}
                          </div>
                          <div style={{ opacity: 0.85 }}>{BARS[key][value as 1 | 2 | 3 | 4].description}</div>
                          <div
                            style={{
                              position: 'absolute',
                              bottom: -5,
                              left: 14,
                              transform: 'rotate(45deg)',
                              width: 10,
                              height: 10,
                              background: '#1a1a18',
                            }}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
