// BarsReference — BARS scale reference cards

import React from 'react';
import { COMPETENCIES, COMPETENCY_KEYS, BARS } from '../constants';

const compColors: Record<string, { color: string; bg: string }> = {
  ACT: { color: 'var(--purple)', bg: 'var(--purple-l)' },
  ADAPT: { color: 'var(--teal)', bg: 'var(--teal-l)' },
  ALIGN: { color: 'var(--amber)', bg: 'var(--amber-l)' },
  ANTICIPATE: { color: 'var(--coral)', bg: 'var(--coral-l)' },
};

export default function BarsReference() {
  return (
    <div>
      <h2 className="text-[20px] font-bold mb-4">BARS Scale Reference</h2>

      <div className="flex flex-col gap-[14px]">
        {COMPETENCY_KEYS.map(key => {
          const comp = COMPETENCIES[key];
          const colors = compColors[key];

          return (
            <div key={key} className="bg-white border border-[#e2e0d8] rounded-r-lg p-5 shadow-card">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-1 h-8 rounded-sm" style={{ background: colors.color }} />
                <div>
                  <div className="text-[15px] font-semibold" style={{ color: colors.color }}>
                    {comp.fullName}
                  </div>
                  <div className="text-[11px] text-[#8a8880]">Weight: {(comp.weight * 100).toFixed(0)}%</div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {([1, 2, 3, 4] as const).map(n => {
                  const anchor = BARS[key][n];
                  return (
                    <div
                      key={n}
                      className="border border-[#e2e0d8] rounded-[7px] p-[10px]"
                      style={{ background: n >= 3 ? colors.bg : 'var(--surface2)' }}
                    >
                      <div className="text-[11px] font-bold mb-[3px]" style={{ color: colors.color }}>
                        {n} — {anchor.label}
                      </div>
                      <div className="text-[11px] text-[#5a5955] leading-[1.45]">
                        {anchor.description}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
