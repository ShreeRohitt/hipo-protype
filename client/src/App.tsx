import React, { useEffect } from 'react';
import { useStore } from './store';
import Login from './components/Login';
import Sidebar from './components/Sidebar';
import { capitalize } from './scoring';
import { ROLE_COLORS } from './constants';
import { jwtDecode } from 'jwt-decode';

import RatingPage from './pages/RatingPage';
import ResultsPage from './pages/ResultsPage';
import SkipPage from './pages/SkipPage';
import BuHeadPage from './pages/BuHeadPage';
import Dashboard from './pages/Dashboard';
import CentralSheet from './pages/CentralSheet';
import OverrideLog from './pages/OverrideLog';
import BarsReference from './pages/BarsReference';
import AdminPage from './pages/AdminPage';

const PAGE_MAP: Record<string, React.ComponentType> = {
  rating: RatingPage,
  results: ResultsPage,
  skip: SkipPage,
  buhead: BuHeadPage,
  dashboard: Dashboard,
  central: CentralSheet,
  overrides: OverrideLog,
  bars: BarsReference,
  admin: AdminPage,
};

type WelcomeStep =
  | { kind?: 'step'; text: string; sub: string }
  | { kind: 'table'; title: string; rows: { label: string; value: string }[]; note?: string };

const ROLE_CONTENT: Record<string, {
  sub: string;
  color: string;
  bg: string;
  steps: WelcomeStep[];
  note: string;
}> = {
  Manager: {
    sub: "Here's what you need to do in this cycle.",
    color: '#534AB7',
    bg: '#EEEDFE',
    steps: [
      { text: 'Assess your direct reportees', sub: 'ACT · ADAPT · ALIGN · ANTICIPATE — score each 1 to 4' },
      { text: 'Lock your full team in one final step', sub: 'All employees must be rated before you can lock' },
      { text: 'Resolve tie-breaks if you want to refine the shortlist', sub: 'Ties at the cutoff score can be manually broken to set a clearer pecking order' },
      {
        kind: 'table',
        title: 'Top Potential Thresholds',
        rows: [{ label: 'LX', value: '60%' }, { label: 'EX', value: '50%' }],
        note: 'Please keep Top Potential selections within the threshold where possible.',
      },
    ],
    note: 'You can only see and rate your direct reports. Ratings cannot be changed once locked.',
  },
  Skip_Manager: {
    sub: 'Rate your direct reportees and review your managers\' decisions before BU Head.',
    color: '#0F6E56',
    bg: '#E1F5EE',
    steps: [
      { text: 'Assess your direct reportees', sub: 'Complete your team assessment on the assessment tab.' },
      { text: 'Review decisions made by managers reporting to you', sub: 'Select a manager from the dropdown to see their team' },
      { text: 'Make changes as you see fit', sub: 'Add comments when you change a manager decision' },
      {
        kind: 'table',
        title: 'Top Potential Thresholds',
        rows: [{ label: 'LX', value: '60%' }, { label: 'EX', value: '50%' }],
        note: 'Please keep Top Potential selections within the threshold where possible.',
      },
    ],
    note: '',
  },
  BU_Head: {
    sub: 'Final review across your full business unit.',
    color: '#854F0B',
    bg: '#FAEEDA',
    steps: [
      { text: 'Assess your direct reportees', sub: 'Complete your own team rating cycle before moving into BU Head review if you manage a team' },
      { text: 'Review decisions made by managers reporting to you', sub: 'Covers all managers and skip managers downstream' },
      { text: 'Make changes as you see fit', sub: 'Add comments when you change an inherited decision' },
      {
        kind: 'table',
        title: 'Top Potential Thresholds',
        rows: [{ label: 'LX', value: '60%' }, { label: 'EX', value: '50%' }],
        note: 'Please keep Top Potential selections within the threshold where possible.',
      },
    ],
    note: 'Your decisions are final and override all upstream decisions. All actions are audited.',
  },
  BUHR: {
    sub: 'Full visibility and proxy review capability.',
    color: '#185FA5',
    bg: '#E6F1FB',
    steps: [
      { text: 'View the complete dataset across all BUs', sub: 'No scope restriction — you see every employee and every decision' },
      { text: 'Use the Central Sheet for reporting and export', sub: 'Filter by manager, stage, or status — export to Excel anytime' },
      { text: 'Make changes as you see fit', sub: 'Act as BU Head proxy and add comments when you change a decision' },
      {
        kind: 'table',
        title: 'Top Potential Thresholds',
        rows: [{ label: 'LX', value: '60%' }, { label: 'EX', value: '50%' }],
        note: 'Please keep Top Potential selections within the threshold where possible.',
      },
    ],
    note: 'All your actions are logged in the audit trail. Proxy overrides are recorded under your name.',
  },
};

function getWelcomeRole(currentUser: ReturnType<typeof useStore.getState>['currentUser']) {
  if (!currentUser) return null;
  if (currentUser.isBuhr) return 'BUHR';
  if (currentUser.isBuHead) return 'BU_Head';
  if (currentUser.isSkip) return 'Skip_Manager';
  if (currentUser.isManager) return 'Manager';
  return null;
}

export default function App() {
  const { currentUser, activePage, logout, toast, isDataLoaded, showRoleGuide, dismissRoleGuide } = useStore();

  useEffect(() => {
    const token = localStorage.getItem('hipo_token');
    if (token && !useStore.getState().currentUser) {
      try {
        const decoded: any = jwtDecode(token);
        if (decoded.exp && decoded.exp * 1000 > Date.now()) {
          useStore.getState().login(decoded);
        } else {
          localStorage.removeItem('hipo_token');
        }
      } catch {
        localStorage.removeItem('hipo_token');
      }
    }
  }, []);

  if (!currentUser) {
    return <Login />;
  }

  if (!isDataLoaded) {
    return <div className="h-screen bg-[var(--bg)] grid place-items-center text-[var(--text3)]">Loading data from server...</div>;
  }

  const PageComponent = PAGE_MAP[activePage] || RatingPage;
  const welcomeRole = getWelcomeRole(currentUser);
  const welcomeContent = welcomeRole ? ROLE_CONTENT[welcomeRole] : null;

  const primaryRole = currentUser.roles[0] || 'Manager';
  const roleColor = ROLE_COLORS[primaryRole] || ROLE_COLORS.Manager;
  const initials = currentUser.name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();

  const roleBadgeColors: Record<string, { bg: string; text: string }> = {
    Manager: { bg: '#e8f0ff', text: '#1d4ed8' },
    Skip_Manager: { bg: '#dff7f3', text: '#115e59' },
    'Skip Manager': { bg: '#dff7f3', text: '#115e59' },
    BU_Head: { bg: '#fceee8', text: '#8c3d20' },
    'BU Head': { bg: '#fceee8', text: '#8c3d20' },
    BUHR: { bg: '#fff3dd', text: '#8c6114' },
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-[var(--bg)] text-[var(--text)]">
      <div className="h-[58px] bg-white/95 border-b border-[var(--border)] flex items-center px-6 gap-4 flex-shrink-0 backdrop-blur-sm">
        <div className="text-[15px] font-semibold tracking-[-0.01em] flex items-center gap-3">
          <div className="w-8 h-8 rounded-[10px] bg-[linear-gradient(135deg,#f8fbff_0%,#eef8f4_100%)] border border-[rgba(37,99,235,0.12)] shadow-[0_10px_20px_rgba(37,99,235,0.12)] grid place-items-center">
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M3 13.5L7.1 9.4L9.6 11.9L14.5 7" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M11.7 7H14.5V9.8" stroke="#0F6E56" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          Top Potential Identification System
        </div>

        <div className="w-px h-6 bg-[var(--border)]" />

        <div className="flex gap-1">
          {currentUser.roles.map(role => {
            const c = roleBadgeColors[role] || { bg: '#eef4fb', text: '#45617f' };
            return (
              <span
                key={role}
                className="px-[8px] py-[3px] rounded-full text-[10px] font-semibold tracking-[0.02em]"
                style={{ background: c.bg, color: c.text }}
              >
                {role.replace('_', ' ')}
              </span>
            );
          })}
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <div
            className="w-7 h-7 rounded-full grid place-items-center text-[10px] font-bold flex-shrink-0"
            style={{ background: roleColor.bg, color: roleColor.text }}
          >
            {initials}
          </div>
          <div className="text-[12px]">
            <div className="font-medium text-[var(--text)]">{capitalize(currentUser.name)}</div>
            <div className="text-[var(--text3)] text-[11px]">{currentUser.email || currentUser.businessUnit || ''}</div>
          </div>
          <div className="w-px h-[22px] bg-[var(--border)]" />
          <button
            onClick={logout}
            className="inline-flex items-center gap-[6px] px-3 py-[7px] rounded-[10px] text-[12px] font-medium bg-[var(--surface2)] text-[var(--text2)] border border-[var(--border)] hover:border-[#2563eb] hover:text-[#2563eb] hover:bg-white transition-all cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          <PageComponent />
        </main>
      </div>

      {showRoleGuide && welcomeContent && (
        <div className="fixed inset-0 z-[2000] flex items-center justify-center px-4" style={{ background: 'rgba(15,23,42,0.45)' }}>
          <div className="w-full max-w-[480px] bg-white rounded-[16px] border border-[#e2e0d8] overflow-hidden">
            <div className="px-5 pt-5 pb-4 border-b border-[#e2e0d8]">
              <div className="text-[11px] font-medium tracking-widest mb-1" style={{ color: welcomeContent.color }}>
                GETTING STARTED
              </div>
              <div className="text-[17px] font-medium text-[#1a1a18]">Welcome, {capitalize(currentUser.name)}</div>
              <div className="text-[13px] text-[#8a8880] mt-[2px]">{welcomeContent.sub}</div>
            </div>

            <div className="px-5 pt-3">
              {welcomeContent.steps.map((step, i) => (
                <div key={i} className={`py-[10px] ${i < welcomeContent.steps.length - 1 ? 'border-b border-[#f0ede8]' : ''}`}>
                  {step.kind === 'table' ? (
                    <div className="flex gap-3">
                      <div
                        className="w-[22px] h-[22px] rounded-full flex items-center justify-center text-[11px] font-medium flex-shrink-0 mt-[1px]"
                        style={{ background: welcomeContent.bg, color: welcomeContent.color }}
                      >
                        {i + 1}
                      </div>
                      <div className="flex-1 rounded-[10px] border border-[#e8e3d8] overflow-hidden">
                        <div className="px-3 py-2 text-[12px] font-semibold" style={{ background: welcomeContent.bg, color: welcomeContent.color }}>
                          {step.title}
                        </div>
                        {step.rows.map(row => (
                          <div key={row.label} className="flex items-center justify-between px-3 py-2 text-[12px] border-t border-[#f0ede8]">
                            <span className="text-[#5a5955]">{row.label}</span>
                            <span className="font-semibold text-[#1a1a18]">{row.value}</span>
                          </div>
                        ))}
                        {step.note ? (
                          <div className="px-3 py-2 text-[11px] text-[#8a8880] border-t border-[#f0ede8] bg-[#fbfaf7]">
                            {step.note}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : (
                    <div className="flex gap-3">
                      <div
                        className="w-[22px] h-[22px] rounded-full flex items-center justify-center text-[11px] font-medium flex-shrink-0 mt-[1px]"
                        style={{ background: welcomeContent.bg, color: welcomeContent.color }}
                      >
                        {i + 1}
                      </div>
                      <div>
                        <div className="text-[13px] text-[#1a1a18] leading-snug">{step.text}</div>
                        <div className="text-[12px] text-[#8a8880] mt-[2px]">{step.sub}</div>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div className="px-5 pb-5 pt-3">
              {welcomeContent.note ? (
                <div
                  className="text-[12px] rounded-[8px] px-3 py-[9px] mb-3 leading-relaxed"
                  style={{ background: welcomeContent.bg, color: welcomeContent.color }}
                >
                  {welcomeContent.note}
                </div>
              ) : null}
              <button
                onClick={dismissRoleGuide}
                className="w-full py-[10px] rounded-[10px] text-[13px] font-medium text-white border-none cursor-pointer"
                style={{ background: welcomeContent.color }}
              >
                Got it, let&apos;s go
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div
          className="fixed bottom-5 right-5 text-white px-[18px] py-[10px] rounded-xl text-[13px] z-[9999] max-w-[320px] shadow-lg"
          style={{
            background: toast.type === 'warn' ? 'var(--amber-t)' : 'var(--blue-t)',
            animation: 'toastIn 0.3s ease-out',
          }}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
