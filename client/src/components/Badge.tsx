// Badge component — status badges with variant-based coloring

import React from 'react';

interface BadgeProps {
  children: React.ReactNode;
  variant?: string;
  className?: string;
}

const variantClasses: Record<string, string> = {
  hipo: 'bg-[#E1F5EE] text-[#085041]',
  watch: 'bg-[#FAEEDA] text-[#854F0B]',
  developing: 'bg-[#e2e0d8] text-[#5a5955]',
  tie: 'bg-[#fff3cd] text-[#856404] border border-[#ffc107]',
  pending: 'bg-[#e2e0d8] text-[#8a8880]',
  'not-hipo': 'bg-[#e2e0d8] text-[#5a5955]',
  confirmed: 'bg-[#E1F5EE] text-[#085041]',
  rejected: 'bg-[#FCEBEB] text-[#791F1F]',
  override: 'bg-[#FAECE7] text-[#712B13]',
  manager: 'bg-[#EEEDFE] text-[#3C3489]',
  skip: 'bg-[#E1F5EE] text-[#085041]',
  buhead: 'bg-[#FAECE7] text-[#712B13]',
  buhr: 'bg-[#FAEEDA] text-[#854F0B]',
  ok: 'bg-[#EAF3DE] text-[#3B6D11]',
};

export function getStatusVariant(status: string): string {
  if (status.startsWith('HiPo')) return 'hipo';
  if (status === 'Watch') return 'watch';
  if (status === 'Tie') return 'tie';
  if (status.includes('Not HiPo') || status === 'Developing') return 'developing';
  if (status === 'Confirmed') return 'confirmed';
  if (status === 'Rejected') return 'rejected';
  return 'pending';
}

export default function Badge({ children, variant = 'pending', className = '' }: BadgeProps) {
  const cls = variantClasses[variant] || variantClasses.pending;
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-[10px] text-[11px] font-medium whitespace-nowrap ${cls} ${className}`}>
      {children}
    </span>
  );
}
