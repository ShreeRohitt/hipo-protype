// App.tsx — Main app shell: Login or Topbar + Sidebar + Page content

import React, { useEffect } from 'react';
import { useStore } from './store';
import Login from './components/Login';
import Sidebar from './components/Sidebar';
import { capitalize } from './scoring';
import { ROLE_COLORS } from './constants';
import { jwtDecode } from 'jwt-decode';

// Pages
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

function getRoleInstruction(currentUser: ReturnType<typeof useStore.getState>['currentUser']) {
  if (!currentUser) return null;

  const hasManagerOnlyRole =
    currentUser.isManager && !currentUser.isSkip && !currentUser.isBuHead && !currentUser.isBuhr;
  const hasSkipRole = currentUser.isSkip;
  const hasBuHeadRole = currentUser.isBuHead;
  const hasBuhrRole = currentUser.isBuhr;

  if (hasBuhrRole) {
    return 'View the full organization in Dashboard and Central Sheet, and use Review & Finalize as a BU Head proxy when BU-level decisions need to be completed.';
  }

  if (hasBuHeadRole) {
    return 'Review and finalize decisions for the full BU hierarchy under you, including managers under skip managers, and change inherited decisions only where a BU-level final call is needed.';
  }

  if (hasSkipRole && currentUser.isManager) {
    return 'Rate your own employees on the four parameters, then use Review & Finalize to review and calibrate the decisions made by the managers mapped under you.';
  }

  if (hasSkipRole) {
    return 'Use Review & Finalize to review manager decisions for the teams mapped under you, and change them only where calibration is needed.';
  }

  if (hasManagerOnlyRole) {
    return 'Rate each employee across the four parameters, use hover on the scale to understand each level, and keep EX/LX Top Potential thresholds in mind before locking the team.';
  }

  return null;
}

export default function App() {
  const { currentUser, activePage, logout, toast, isDataLoaded, showRoleGuide, dismissRoleGuide } = useStore();

  // Restore session from JWT token on page load / refresh
  useEffect(() => {
    const token = localStorage.getItem('hipo_token');
    if (token && !useStore.getState().currentUser) {
      try {
        const decoded: any = jwtDecode(token);
        // Check token hasn't expired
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
  const roleInstruction = getRoleInstruction(currentUser);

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
      {/* Topbar */}
      <div className="h-[58px] bg-white/95 border-b border-[var(--border)] flex items-center px-6 gap-4 flex-shrink-0 backdrop-blur-sm">
        {/* Logo */}
        <div className="text-[15px] font-semibold tracking-[-0.01em] flex items-center gap-3">
          <div className="w-8 h-8 rounded-[10px] bg-[linear-gradient(135deg,#f8fbff_0%,#eef8f4_100%)] border border-[rgba(37,99,235,0.12)] shadow-[0_10px_20px_rgba(37,99,235,0.12)] grid place-items-center">
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
              <path d="M3 13.5L7.1 9.4L9.6 11.9L14.5 7" stroke="#2563eb" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M11.7 7H14.5V9.8" stroke="#0F6E56" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          Top Potential Identification System
        </div>

        {/* Separator */}
        <div className="w-px h-6 bg-[var(--border)]" />

        {/* Role pills */}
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

        {/* User info (right side) */}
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

      {/* Shell: Sidebar + Main */}
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          <PageComponent />
        </main>
      </div>

      {showRoleGuide && roleInstruction && (
        <div className="fixed inset-0 z-[9998] bg-[rgba(15,23,42,0.28)] backdrop-blur-[2px] grid place-items-center p-6">
          <div className="w-full max-w-[520px] rounded-[24px] border border-[var(--border)] bg-white shadow-modal overflow-hidden">
            <div className="px-7 py-6 border-b border-[var(--border)] bg-[linear-gradient(180deg,#ffffff_0%,#f7fbff_100%)]">
              <div className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--text)]">Welcome, {capitalize(currentUser.name)}</div>
              <div className="mt-1 text-[12px] text-[var(--text3)]">A quick guide for your current role in the process.</div>
            </div>
            <div className="px-7 py-6">
              <div className="rounded-[18px] border border-[rgba(37,99,235,0.12)] bg-[var(--surface2)] px-5 py-4 text-[14px] leading-relaxed text-[var(--text2)]">
                <span className="font-semibold text-[var(--blue-t)]">Your role guide:</span> {roleInstruction}
              </div>
              <div className="mt-5 flex justify-end">
                <button
                  onClick={dismissRoleGuide}
                  className="inline-flex items-center justify-center py-[10px] px-5 rounded-[14px] text-[13px] font-medium bg-[var(--blue)] text-white hover:bg-[var(--blue-t)] transition-all border-none cursor-pointer"
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toast */}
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
