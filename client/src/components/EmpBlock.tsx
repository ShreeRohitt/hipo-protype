// EmpBlock — Collapsible employee card with competency ratings and override controls

import React, { useEffect, useState } from 'react';
import { Employee, CompetencyKey } from '../types';
import { useStore } from '../store';
import { COMPETENCIES, COMPETENCY_KEYS, BARS } from '../constants';
import { calcScore, systemDecision, getRatingValue } from '../scoring';
import Badge, { getStatusVariant } from './Badge';
import { capitalize } from '../scoring';

interface EmpBlockProps {
  employee: Employee;
  pool: Employee[];
}

/* ── Pill color map per competency ── */
const PILL_COLORS: Record<CompetencyKey, { fill: string; light: string; text: string }> = {
  ACT:        { fill: '#534AB7', light: '#EEEDFE', text: '#3C3489' },
  ADAPT:      { fill: '#0F6E56', light: '#E1F5EE', text: '#085041' },
  ALIGN:      { fill: '#BA7517', light: '#FAEEDA', text: '#854F0B' },
  ANTICIPATE: { fill: '#993C1D', light: '#FAECE7', text: '#712B13' },
};

export default function EmpBlock({ employee, pool }: EmpBlockProps) {
  const [open, setOpen] = useState(false);
  const [ovOpen, setOvOpen] = useState(false);
  const [ovDecision, setOvDecision] = useState('HiPo');
  const [ovJustification, setOvJustification] = useState('');
  const { ratings, mgrOverrides, workflowRecords, setRating, saveMgrOverride, removeMgrOverride, showToast } = useStore();

  const rating = ratings[employee.empId];
  const locked = !!rating?.locked;
  const score = calcScore(rating);
  const sys = systemDecision(employee.empId, pool, ratings);
  const ov = mgrOverrides[employee.empId];
  const workflow = workflowRecords[employee.empId];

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
    if (ovJustification.trim().length < 50) {
      showToast('Justification must be at least 50 characters', 'warn');
      return;
    }
    saveMgrOverride(employee.empId, ovDecision, ovJustification.trim());
  };

  const scoreRingClass = score !== null
    ? (score >= 3 ? 'border-[#0F6E56] bg-[#E1F5EE] text-[#085041]' :
       score >= 2 ? 'border-[#BA7517] bg-[#FAEEDA] text-[#854F0B]' :
       'border-[#d0cec5] bg-[#e2e0d8] text-[#5a5955]')
    : '';

  /* ── Count how many competencies are rated ── */
  const ratedCount = COMPETENCY_KEYS.filter(k => getRatingValue(rating, k) !== null).length;

  return (
    <div className={`bg-white border border-[#e2e0d8] rounded-xl mb-2 transition-shadow hover:shadow-md ${locked ? 'opacity-90' : ''}`}>
      {/* Header */}
      <div
        onClick={() => setOpen(!open)}
        className="px-[14px] py-[11px] flex items-center gap-[10px] cursor-pointer select-none hover:bg-[#f8f7f4] rounded-xl"
      >
        <div className="flex-1">
          <div className="font-medium text-[14px]">{capitalize(employee.name)}</div>
          <div className="text-[11px] text-[#8a8880]">
            {employee.empId} · {employee.designation || ''} · {employee.location || ''} · {employee.tenure} yrs
          </div>
        </div>

        {score !== null ? (
          <div className={`w-10 h-10 rounded-full flex items-center justify-center text-[12px] font-bold border-2 flex-shrink-0 ${scoreRingClass}`}>
            {score.toFixed(2)}
          </div>
        ) : (
          <span className="text-[11px] text-[#8a8880]">Unrated</span>
        )}

        {locked ? (
          <Badge variant="ok" className="ml-2">🔒 Locked</Badge>
        ) : ratedCount === 0 ? (
          <Badge variant="pending" className="ml-2">Not Started</Badge>
        ) : ratedCount < 4 ? (
          <Badge variant="watch" className="ml-2">In Progress</Badge>
        ) : (
          <Badge variant="ok" className="ml-2">Completed</Badge>
        )}

        <span className={`text-[#8a8880] text-[12px] flex-shrink-0 ml-2 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}>
          ▾
        </span>
      </div>

      {/* Panel */}
      {open && (
        <div className="px-[14px] pb-4 border-t border-[#e2e0d8]">
          {locked && score !== null && (
            <div className="mt-[10px] px-[14px] py-[10px] rounded-lg bg-[#EAF3DE] text-[#3B6D11] text-[13px] border border-[rgba(59,109,17,0.2)]">
              ✓ Locked. Score: <strong>{score.toFixed(2)} / 4.00</strong>
            </div>
          )}

          {/* ── Compact competency rows ── */}
          <div className="mt-[14px] flex flex-col gap-[6px]">
            {COMPETENCY_KEYS.map(key => {
              const comp = COMPETENCIES[key];
              const colors = PILL_COLORS[key];
              const currentVal = getRatingValue(rating, key);

              return (
                <div key={key} className="rounded-lg bg-[#f8f7f4] border border-[#e2e0d8] px-[14px] py-[10px]">
                  <div className="flex items-center gap-3">
                    {/* Color accent bar */}
                    <div className="w-[3px] h-8 rounded-full flex-shrink-0" style={{ background: colors.fill }} />

                    {/* Label + weight */}
                    <div className="min-w-[140px]">
                      <div className="text-[13px] font-semibold leading-tight" style={{ color: colors.fill }}>
                        {comp.label}
                      </div>
                      <div className="text-[10px] text-[#8a8880] leading-tight">
                        {(comp.weight * 100).toFixed(0)}% weight
                      </div>
                      <p className="text-xs italic text-[#8a8884] mt-0.5">{comp.question}</p>
                    </div>

                  </div>

                  {/* BARS rating cards */}
                  <div className="flex flex-col gap-2 mt-2">
                    {([1, 2, 3, 4] as const).map(level => {
                      const anchor = BARS[key][level];
                      const selected = currentVal === level;
                      return (
                        <button
                          key={level}
                          onClick={() => handleSetRating(key, level)}
                          disabled={locked}
                          className={`flex items-start gap-3 p-3 rounded-lg border-2 text-left transition-all ${
                            selected
                              ? 'border-[var(--comp-color)] bg-[var(--comp-color-light)]'
                              : 'border-[#e2e0d8] hover:border-[#c5c3bc]'
                          } ${locked ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                          style={{
                            '--comp-color': colors.fill,
                            '--comp-color-light': colors.light,
                            borderColor: selected ? colors.fill : undefined,
                            backgroundColor: selected ? colors.light : undefined,
                          } as React.CSSProperties}
                        >
                          <span
                            className="flex-shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-sm font-bold"
                            style={{
                              background: selected ? colors.fill : '#f0eeea',
                              color: selected ? 'white' : '#5a5955',
                            }}
                          >
                            {level}
                          </span>
                          <div>
                            <span
                              className="font-semibold text-sm"
                              style={{ color: selected ? colors.fill : '#3a3935' }}
                            >
                              {anchor.label}
                            </span>
                            <p className="text-xs text-[#6a6965] mt-0.5 leading-relaxed">{anchor.description}</p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Override box (only when locked and not pending) */}
          {locked && sys !== 'Pending' && (
            <div className="mt-[11px] p-[11px] border border-dashed border-[#BA7517] rounded-lg bg-[#fffbf0]">
              <h4 className="text-[12px] font-semibold text-[#854F0B] mb-[7px]">
                ⚙ System: <Badge variant={getStatusVariant(sys)}>{sys === 'Tie' ? 'Tie — Pending Decision' : sys}</Badge>
              </h4>

              {sys === 'Tie' && (
                <div className="mb-2 px-[14px] py-[10px] rounded-lg bg-[#FAEEDA] text-[#854F0B] text-[12px] border border-[rgba(186,117,23,0.2)]">
                  ⚠ Score tied at 25% boundary. A manager decision is required.
                </div>
              )}

              {ov && (
                <div className="mb-2 px-[14px] py-[10px] rounded-lg bg-[#EAF3DE] text-[#3B6D11] text-[13px] border border-[rgba(59,109,17,0.2)] flex items-center gap-2">
                  Override: <strong>{ov.decision}</strong> — "{ov.justification}"
                  <button
                    onClick={() => removeMgrOverride(employee.empId, ov.id)}
                    className="ml-2 px-3 py-[5px] bg-[#FCEBEB] text-[#791F1F] border border-[rgba(163,45,45,0.2)] rounded-[6px] text-[12px] cursor-pointer hover:bg-[#A32D2D] hover:text-white transition-all"
                  >
                    Remove
                  </button>
                </div>
              )}

              <label
                className={`text-[13px] flex items-center gap-[6px] ${workflow && !workflow.teamLocked ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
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
                    <option value="HiPo">Mark as HiPo</option>
                    <option value="Not HiPo">Remove from HiPo</option>
                  </select>
                  <textarea
                    value={ovJustification}
                    onChange={e => setOvJustification(e.target.value)}
                    placeholder="Mandatory justification…"
                    className="w-full px-3 py-[9px] border border-[#d0cec5] rounded-lg text-[13px] mt-[6px] resize-y min-h-[60px] font-inherit"
                  />
                  <span className="text-xs text-[#8a8884]">{ovJustification.trim().length}/50 characters</span>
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
