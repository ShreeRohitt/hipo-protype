// Sidebar — role-based navigation with badge counts

import React from 'react';
import { useStore } from '../store';
import { systemDecision } from '../scoring';

interface NavSection {
  title: string;
  items: { id: string; icon: string; label: string; badge?: number }[];
}

export default function Sidebar() {
  const { currentUser, activePage, setActivePage, ratings, skipOverrides } = useStore();
  if (!currentUser) return null;

  const sections: NavSection[] = [];

  if (currentUser.isManager) {
    const pendCount = (currentUser.myEmps || []).filter(e => !ratings[e.empId]?.locked).length;
    sections.push({
      title: 'My Team',
      items: [
        { id: 'rating', icon: '✎', label: 'Rate Employees', badge: pendCount || undefined },
        { id: 'results', icon: '◆', label: 'My Results' },
      ],
    });
  }

  if (currentUser.isSkip) {
    const emps = currentUser.skipEmps || [];
    const pendCount = emps.filter(e => {
      const sys = systemDecision(e.empId, emps, ratings);
      return (sys === 'HiPo' || sys === 'Tie') && !skipOverrides[e.empId];
    }).length;
    sections.push({
      title: 'Skip Review',
      items: [
        { id: 'skip', icon: '✔', label: 'Review & Confirm', badge: pendCount || undefined },
      ],
    });
  }

  if (currentUser.isBuHead) {
    sections.push({
      title: 'BU Actions',
      items: [
        { id: 'buhead', icon: '◈', label: 'Override & Finalise' },
      ],
    });
  }

  if (currentUser.isSkip || currentUser.isBuHead || currentUser.isBuhr) {
    sections.push({
      title: 'Analytics',
      items: [
        { id: 'dashboard', icon: '▦', label: 'Dashboard' },
        { id: 'central', icon: '≡', label: 'Central Sheet' },
        { id: 'overrides', icon: '⚠', label: 'Override Log' },
      ],
    });
  }

  if (currentUser.isBuHead || currentUser.isBuhr) {
    sections.push({
      title: 'Administration',
      items: [
        { id: 'admin', icon: '↑', label: 'Data Uploads' },
      ],
    });
  }

  sections.push({
    title: 'Reference',
    items: [
      { id: 'bars', icon: '?', label: 'BARS Scale' },
    ],
  });

  return (
    <aside className="w-[210px] bg-white border-r border-[#e2e0d8] overflow-y-auto flex-shrink-0">
      {sections.map(sec => (
        <div key={sec.title}>
          <div className="px-[10px] pt-[9px] pb-[3px] text-[10px] font-semibold text-[#8a8880] uppercase tracking-wider">
            {sec.title}
          </div>
          {sec.items.map(item => {
            const isActive = activePage === item.id;
            return (
              <div
                key={item.id}
                onClick={() => setActivePage(item.id)}
                className={`flex items-center gap-2 py-[7px] px-[10px] cursor-pointer text-[13px] rounded-[7px] mx-[6px] my-[1px] transition-all
                  ${isActive ? 'bg-[#EEEDFE] text-[#3C3489] font-medium' : 'text-[#5a5955] hover:bg-[#f8f7f4] hover:text-[#1a1a18]'}`}
              >
                <span className="text-[13px] w-[18px] text-center flex-shrink-0">{item.icon}</span>
                {item.label}
                {item.badge ? (
                  <span className="ml-auto bg-[#BA7517] text-white text-[10px] px-[6px] py-[1px] rounded-[10px] font-semibold">
                    {item.badge}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      ))}
    </aside>
  );
}
