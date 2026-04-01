import React from 'react';
import { useStore } from '../store';

interface NavSection {
  title: string;
  items: { id: string; icon: string; label: string; badge?: number }[];
}

export default function Sidebar() {
  const { currentUser, activePage, setActivePage, ratings, workflowRecords } = useStore();
  if (!currentUser) return null;

  const sections: NavSection[] = [];
  const myTeamItems: NavSection['items'] = [];

  if (currentUser.isManager) {
    const pendCount = (currentUser.myEmps || []).filter(e => !ratings[e.empId]?.locked).length;
    myTeamItems.push(
      { id: 'rating', icon: '✎', label: 'Assess Employees', badge: pendCount || undefined },
      { id: 'results', icon: '◆', label: 'Assessment Summary' },
    );
  }

  if (currentUser.isSkip) {
    myTeamItems.push({ id: 'skip', icon: '✓', label: 'Review & Finalize' });
  }

  if (currentUser.isBuHead || currentUser.isBuhr) {
    const reviewScope = currentUser.isBuHead ? currentUser.buEmps || [] : currentUser.hrEmps || [];
    const buScopeIds = new Set(reviewScope.map(e => e.empId));
    const buScopeRecords = Object.values(workflowRecords).filter(record => buScopeIds.has(record.empId));
    const pendingBuManagerCount = [
      ...new Set(
        buScopeRecords
          .filter(record => record.teamDecisionReady && (!record.skipRequired || record.skipReviewComplete) && !record.buHeadDecision)
          .map(record => record.managerEmpId || record.managerName)
          .filter(Boolean),
      ),
    ].length;

    myTeamItems.push({
      id: 'buhead',
      icon: '◈',
      label: 'Review & Finalize',
      badge: pendingBuManagerCount || undefined,
    });
  }

  if (myTeamItems.length) {
    myTeamItems.push({ id: 'bars', icon: '☰', label: 'BARS Scale' });
    sections.push({
      title: 'My Team',
      items: myTeamItems,
    });
  }

  if (currentUser.isSkip || currentUser.isBuHead || currentUser.isBuhr) {
    sections.push({
      title: 'Analytics',
      items: [
        { id: 'dashboard', icon: '▦', label: 'Dashboard' },
        { id: 'central', icon: '☰', label: 'Central Sheet' },
        { id: 'overrides', icon: '⚠', label: 'Override Log' },
      ],
    });
  }

  if (currentUser.isBuHead || currentUser.isBuhr) {
    sections.push({
      title: 'Administration',
      items: [{ id: 'admin', icon: '↑', label: 'Data Uploads' }],
    });
  }

  return (
    <aside className="w-[190px] bg-white/92 border-r border-[var(--border)] overflow-y-auto flex-shrink-0 backdrop-blur-sm">
      {sections.map(sec => (
        <div key={sec.title} className="py-2">
          <div className="px-3 pt-3 pb-2 text-[10px] font-semibold text-[var(--text3)] uppercase tracking-[0.16em]">
            {sec.title}
          </div>
          {sec.items.map(item => {
            const isActive = activePage === item.id;
            return (
              <div
                key={item.id}
                onClick={() => setActivePage(item.id)}
                className={`flex items-center gap-2 py-[9px] px-3 cursor-pointer text-[13px] rounded-[12px] mx-2 my-[2px] transition-all ${
                  isActive
                    ? 'bg-[var(--blue-l)] text-[var(--blue-t)] font-medium border border-[rgba(37,99,235,0.14)]'
                    : 'text-[var(--text2)] border border-transparent hover:bg-[var(--surface2)] hover:text-[var(--text)]'
                }`}
              >
                <span className="text-[13px] w-[16px] text-center flex-shrink-0">{item.icon}</span>
                {item.label}
                {item.badge ? (
                  <span className="ml-auto bg-[#2563eb] text-white text-[10px] px-[7px] py-[2px] rounded-full font-semibold">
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
