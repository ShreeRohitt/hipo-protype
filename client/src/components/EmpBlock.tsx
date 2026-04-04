import React, { useState } from 'react';
import { Employee, CompetencyKey } from '../types';
import { useStore } from '../store';
import { COMPETENCIES, COMPETENCY_KEYS, BARS } from '../constants';
import { calcScore, systemDecision, getRatingValue, decisionScoreRingClass, capitalize, formatLevelChip, formatLevelLabel } from '../scoring';
import Badge from './Badge';

interface EmpBlockProps {
  employee: Employee;
  pool: Employee[];
}

const PILL_COLORS: Record<CompetencyKey, { fill: string; light: string; text: string }> = {
  ACT: { fill: '#534AB7', light: '#EEEDFE', text: '#3C3489' },
  ADAPT: { fill: '#0F6E56', light: '#E1F5EE', text: '#085041' },
  ALIGN: { fill: '#BA7517', light: '#FAEEDA', text: '#854F0B' },
  ANTICIPATE: { fill: '#993C1D', light: '#FAECE7', text: '#712B13' },
};

export default function EmpBlock({ employee, pool }: EmpBlockProps) {
  const [open, setOpen] = useState(false);
  const [hoveredPill, setHoveredPill] = useState<{ key: CompetencyKey; level: number } | null>(null);
  const { ratings, workflowRecords, setRating } = useStore();

  const rating = ratings[employee.empId];
  const locked = !!rating?.locked;
  const score = calcScore(rating);
  const system = systemDecision(employee.empId, pool, ratings);
  const workflow = workflowRecords[employee.empId];
  const visibleDecision = workflow?.managerDecision === 'HiPo' || workflow?.managerDecision === 'Tie' ? 'HiPo' : system;
  const levelLabel = formatLevelLabel(employee.level || '');
  const levelChip = formatLevelChip(employee.level || '', employee.designation || '');

  const handleSetRating = (key: CompetencyKey, value: number) => {
    if (locked) return;
    setRating(employee.empId, key, value);
  };

  const scoreRingClass = score !== null ? decisionScoreRingClass(visibleDecision) : '';
  const ratedCount = COMPETENCY_KEYS.filter(key => getRatingValue(rating, key) !== null).length;

  return (
    <div className={`bg-white border border-[#e2e0d8] rounded-xl mb-2 transition-shadow hover:shadow-md ${locked ? 'opacity-90' : ''}`}>
      <div
        onClick={() => setOpen(!open)}
        className="px-[14px] py-[11px] flex items-center gap-[10px] cursor-pointer select-none hover:bg-[#f8f7f4] rounded-xl"
      >
        <div className="flex-1">
          <div className="font-medium text-[14px] flex items-center gap-2">
            <span>{capitalize(employee.name)}</span>
            <span className="px-2 py-[2px] rounded-full text-[10px] font-semibold bg-[#f0eeea] text-[#5a5955]">
              {levelChip}
            </span>
          </div>
          <div className="text-[11px] text-[#8a8880]">
            {employee.empId} · {levelLabel} · {employee.designation || ''} · {employee.location || ''} · {employee.tenure} yrs
          </div>
        </div>

        {score !== null ? (
          <div className={`w-10 h-10 rounded-full flex items-center justify-center text-[12px] font-bold border-2 flex-shrink-0 ${scoreRingClass}`}>
            {score.toFixed(2)}
          </div>
        ) : (
          <span className="text-[11px] text-[#8a8880]">Not assessed</span>
        )}

        <Badge variant={locked ? 'ok' : 'pending'} className="ml-2">
          {locked ? '🔒 Locked' : `✎ ${ratedCount}/4`}
        </Badge>

        <span className={`text-[#8a8880] text-[12px] flex-shrink-0 ml-2 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}>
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
                        {(comp.weight * 100).toFixed(0)}% weightage
                      </div>
                    </div>

                    <div className="flex items-center gap-[6px]">
                      {([1, 2, 3, 4] as const).map(level => {
                        const anchor = BARS[key][level];
                        const selected = currentVal === level;
                        const isHovered = hoveredPill?.key === key && hoveredPill?.level === level;

                        return (
                          <div key={level} className="relative">
                            <button
                              type="button"
                              disabled={locked}
                              onClick={() => handleSetRating(key, level)}
                              onMouseEnter={() => setHoveredPill({ key, level })}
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
                                boxShadow: selected ? `0 2px 8px ${colors.fill}40` : isHovered ? '0 2px 8px rgba(0,0,0,0.12)' : 'none',
                                opacity: locked ? 0.65 : 1,
                              }}
                            >
                              {level}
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
                                  {level} — {anchor.label}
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
                      <div className="ml-2 px-[10px] py-[3px] rounded-full text-[11px] font-medium transition-all" style={{ background: colors.light, color: colors.text }}>
                        {selectedAnchor.label}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {locked && system !== 'Pending' && (
            <div className="mt-[11px] p-[11px] border border-dashed border-[#BA7517] rounded-lg bg-[#fffbf0]">
              <h4 className="text-[12px] font-semibold text-[#854F0B] mb-[7px]">You can view assessment summary to see the order</h4>

              {system === 'Tie' && (
                <div className="mb-2 px-[14px] py-[10px] rounded-lg bg-[#FAEEDA] text-[#854F0B] text-[12px] border border-[rgba(186,117,23,0.2)]">
                  ⚠ Score tied at the threshold cutoff for this level group, you can resolve it if you want a clearer pecking order
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
