// EmpBlock — Collapsible employee card with competency ratings and override controls

import React, { useEffect, useState } from 'react';
import { Employee, CompetencyKey } from '../types';
import { useStore } from '../store';
import { COMPETENCIES, COMPETENCY_KEYS, BARS } from '../constants';
import { calcScore, systemDecision, getRatingValue, formatDecisionLabel } from '../scoring';
import Badge, { getStatusVariant } from './Badge';
import { capitalize } from '../scoring';

interface EmpBlockProps {
  employee: Employee;
  pool: Employee[];
}

/* ── Pill color map per competency ── */
const PILL_COLORS: Record<CompetencyKey, { fill: string; light: string; text: string }> = {
  ACT: { fill: '#534AB7', light: '#EEEDFE', text: '#3C3489' },
  ADAPT: { fill: '#0F6E56', light: '#E1F5EE', text: '#085041' },
  ALIGN: { fill: '#BA7517', light: '#FAEEDA', text: '#854F0B' },
  ANTICIPATE: { fill: '#993C1D', light: '#FAECE7', text: '#712B13' },
};

export default function EmpBlock({ employee, pool }: EmpBlockProps) {
  const [open, setOpen] = useState(false);
  const [ovOpen, setOvOpen] = useState(false);
  const [ovDecision, setOvDecision] = useState('HiPo');
  const [ovJustification, setOvJustification] = useState('');
  const [hoveredPill, setHoveredPill] = useState<{ key: CompetencyKey; level: number } | null>(
    null,
  );

  const { ratings, mgrOverrides, workflowRecords, setRating, saveMgrOverride, removeMgrOverride, showToast } =
    useStore();

  const rating = ratings[employee.empId];
  const locked = !!rating?.locked;
  const score = calcScore(rating);
  const sys = systemDecision(employee.empId, pool, ratings);
  const ov = mgrOverrides[employee.empId];
  const workflow = workflowRecords[employee.empId];
  const levelLabel = employee.level?.toUpperCase().includes('LX')
    ? 'LX'
    : employee.level?.toUpperCase().includes('EX')
      ? 'EX'
      : employee.level || '—';

  useEffect(() => {
    if (ov) {
      setOvDecision(ov.decision);
      setOvJustification(ov.justification);
      setOvOpen(true);
      return;
    }

    setOvDecision('HiPo');
    setOvJustification('');
  }, [ov]);

  const handleSetRating = (key: CompetencyKey, value: number) => {
    if (locked) return;
    setRating(employee.empId, key, value);
  };

  const handleSaveOverride = () => {
    if (!ovJustification.trim()) {
      showToast('Justification is mandatory.', 'warn');
      return;
    }
    saveMgrOverride(employee.empId, ovDecision, ovJustification.trim());
  };

  const scoreRingClass =
    score !== null
      ? score >= 3
        ? 'border-[#0F6E56] bg-[#E1F5EE] text-[#085041]'
        : score >= 2
          ? 'border-[#BA7517] bg-[#FAEEDA] text-[#854F0B]'
          : 'border-[#d0cec5] bg-[#e2e0d8] text-[#5a5955]'
      : '';

  /* ── Count how many competencies are rated ── */
  const ratedCount = COMPETENCY_KEYS.filter(k => getRatingValue(rating, k) !== null).length;

  return (
    <div
      className={`bg-white border border-[#e2e0d8] rounded-xl mb-2 transition-shadow hover:shadow-md ${
        locked ? 'opacity-90' : ''
      }`}
    >
      <div
        onClick={() => setOpen(!open)}
        className="px-[14px] py-[11px] flex items-center gap-[10px] cursor-pointer select-none hover:bg-[#f8f7f4] rounded-xl"
      >
        <div className="flex-1">
          <div className="font-medium text-[14px] flex items-center gap-2">
            <span>{capitalize(employee.name)}</span>
            <span className="px-2 py-[2px] rounded-full text-[10px] font-semibold bg-[#f0eeea] text-[#5a5955]">
              {levelLabel}
            </span>
          </div>
          <div className="text-[11px] text-[#8a8880]">
            {employee.empId} · {levelLabel} · {employee.designation || ''} · {employee.location || ''} ·{' '}
            {employee.tenure} yrs
          </div>
        </div>

        {score !== null ? (
          <div
            className={`w-10 h-10 rounded-full flex items-center justify-center text-[12px] font-bold border-2 flex-shrink-0 ${scoreRingClass}`}
          >
            {score.toFixed(2)}
          </div>
        ) : (
          <span className="text-[11px] text-[#8a8880]">Unrated</span>
        )}

        <Badge variant={locked ? 'ok' : 'pending'} className="ml-2">
          {locked ? '🔒 Locked' : `✎ ${ratedCount}/4`}
        </Badge>

        <span
          className={`text-[#8a8880] text-[12px] flex-shrink-0 ml-2 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        >
          ▾
        </span>
      </div>

      {open && (
        <div className="px-[14px] pb-4 border-t border-[#e2e0d8]">
          {locked && score !== null && (
            <div className="mt-[10px] px-[14px] py-[10px] rounded-lg bg-[#EAF3DE] text-[#3B6D11] text-[13px] border border-[rgba(59,109,17,0.2)]">
              ✓ Locked. Score: <strong>{score.toFixed(2)} / 4.00</strong>
            </div>
          )}

          <div className="mt-[14px] flex flex-col gap-[6px]">
            {COMPETENCY_KEYS.map(key => {
              const comp = COMPETENCIES[key];
              const colors = PILL_COLORS[key];
              const currentVal = getRatingValue(rating, key);
              const selectedAnchor = currentVal !== null ? BARS[key][currentVal as 1 | 2 | 3 | 4] : null;

              return (
                <div key={key} className="rounded-lg bg-[#f8f7f4] border border-[#e2e0d8] px-[14px] py-[10px]">
                  <div className="flex items-center gap-3">
                    <div className="w-[3px] h-8 rounded-full flex-shrink-0" style={{ background: colors.fill }} />

                    <div className="min-w-[140px]">
                      <div className="text-[13px] font-semibold leading-tight" style={{ color: colors.fill }}>
                        {comp.label}
                      </div>
                      <div className="text-[10px] text-[#8a8880] leading-tight">
                        {(comp.weight * 100).toFixed(0)}% weight
                      </div>
                    </div>

                    <div className="flex items-center gap-[6px]">
                      {([1, 2, 3, 4] as const).map(n => {
                        const anchor = BARS[key][n];
                        const selected = currentVal === n;
                        const isHovered = hoveredPill?.key === key && hoveredPill?.level === n;

                        return (
                          <div key={n} className="relative">
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => handleSetRating(key, n)}
                              onMouseEnter={() => setHoveredPill({ key, level: n })}
                              onMouseLeave={() => setHoveredPill(null)}
                              className="rating-pill"
                              style={{
                                width: 36,
                                height: 36,
                                borderRadius: '50%',
                                border: `2px solid ${selected ? colors.fill : '#d0cec5'}`,
                                background: selected ? colors.fill : 'white',
                                color: selected ? 'white' : '#5a5955',
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: locked ? 'default' : 'pointer',
                                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                                transform: isHovered && !locked ? 'scale(1.15)' : 'scale(1)',
                                boxShadow: selected
                                  ? `0 2px 8px ${colors.fill}40`
                                  : isHovered
                                    ? '0 2px 8px rgba(0,0,0,0.12)'
                                    : 'none',
                                opacity: locked ? 0.65 : 1,
                              }}
                            >
                              {n}
                            </button>

                            {isHovered && !locked && (
                              <div
                                className="rating-tooltip"
                                style={{
                                  position: 'absolute',
                                  bottom: 'calc(100% + 8px)',
                                  left: '50%',
                                  transform: 'translateX(-50%)',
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
                                  {n} — {anchor.label}
                                </div>
                                <div style={{ opacity: 0.85 }}>{anchor.description}</div>
                                <div
                                  style={{
                                    position: 'absolute',
                                    bottom: -5,
                                    left: '50%',
                                    transform: 'translateX(-50%) rotate(45deg)',
                                    width: 10,
                                    height: 10,
                                    background: '#1a1a18',
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>

                    {selectedAnchor && (
                      <div
                        className="ml-2 px-[10px] py-[3px] rounded-full text-[11px] font-medium transition-all"
                        style={{ background: colors.light, color: colors.text }}
                      >
                        {selectedAnchor.label}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {locked && sys !== 'Pending' && (
            <div className="mt-[11px] p-[11px] border border-dashed border-[#BA7517] rounded-lg bg-[#fffbf0]">
              <h4 className="text-[12px] font-semibold text-[#854F0B] mb-[7px]">
                ⚙ System: <Badge variant={getStatusVariant(sys)}>{formatDecisionLabel(sys)}</Badge>
              </h4>

              {sys === 'Tie' && (
                <div className="mb-2 px-[14px] py-[10px] rounded-lg bg-[#FAEEDA] text-[#854F0B] text-[12px] border border-[rgba(186,117,23,0.2)]">
                  ⚠ Score tied at the Top Potential cutoff for this level group. A manager decision is required.
                </div>
              )}

              {ov && (
                <div className="mb-2 px-[14px] py-[10px] rounded-lg bg-[#EAF3DE] text-[#3B6D11] text-[13px] border border-[rgba(59,109,17,0.2)] flex items-center gap-2">
                  Override: <strong>{formatDecisionLabel(ov.decision)}</strong> — "{ov.justification}"
                  <button
                    onClick={() => removeMgrOverride(employee.empId, ov.id)}
                    className="ml-2 px-3 py-[5px] bg-[#FCEBEB] text-[#791F1F] border border-[rgba(163,45,45,0.2)] rounded-[6px] text-[12px] cursor-pointer hover:bg-[#A32D2D] hover:text-white transition-all"
                  >
                    Remove
                  </button>
                </div>
              )}

              <label
                className={`text-[13px] flex items-center gap-[6px] ${
                  workflow && !workflow.teamLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'
                }`}
                onClick={() => {
                  if (workflow && !workflow.teamLocked) return;
                  setOvOpen(!ovOpen);
                }}
              >
                <input
                  type="checkbox"
                  checked={!!ov || ovOpen}
                  readOnly
                  disabled={!!workflow && !workflow.teamLocked}
                  className="accent-[#BA7517]"
                />
                Override recommendation
              </label>

              {(ovOpen || ov) && (!workflow || workflow.teamLocked) && (
                <div className="mt-[7px]">
                  <select
                    value={ovDecision}
                    onChange={e => setOvDecision(e.target.value)}
                    className="w-[180px] px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px] mt-2"
                  >
                    <option value="HiPo">Mark as Top Potential</option>
                    <option value="Not HiPo">Remove from Top Potential</option>
                  </select>
                  <textarea
                    value={ovJustification}
                    onChange={e => setOvJustification(e.target.value)}
                    placeholder="Mandatory justification…"
                    className="w-full px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px] mt-[6px] resize-y min-h-[60px] font-inherit"
                  />
                  <button
                    onClick={handleSaveOverride}
                    className="mt-[6px] inline-flex items-center gap-[6px] px-3 py-[5px] rounded-[6px] text-[12px] font-medium bg-white text-[#5a5955] border border-[#d0cec5] hover:border-[#534AB7] hover:text-[#534AB7] transition-all cursor-pointer"
                  >
                    Save Override
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
