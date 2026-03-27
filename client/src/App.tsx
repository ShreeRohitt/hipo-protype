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

export default function App() {
  const { currentUser, activePage, logout, toast, isDataLoaded } = useStore();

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
    return <div className="h-screen bg-[#f8f7f4] grid place-items-center text-[#8a8880]">Loading data from server...</div>;
  }

  const PageComponent = PAGE_MAP[activePage] || RatingPage;

  const primaryRole = currentUser.roles[0] || 'Manager';
  const roleColor = ROLE_COLORS[primaryRole] || ROLE_COLORS.Manager;
  const initials = currentUser.name.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase();

  const roleBadgeColors: Record<string, { bg: string; text: string }> = {
    Manager: { bg: '#EEEDFE', text: '#3C3489' },
    Skip_Manager: { bg: '#E1F5EE', text: '#085041' },
    'Skip Manager': { bg: '#E1F5EE', text: '#085041' },
    BU_Head: { bg: '#FAECE7', text: '#712B13' },
    'BU Head': { bg: '#FAECE7', text: '#712B13' },
    BUHR: { bg: '#FAEEDA', text: '#854F0B' },
  };

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {/* Topbar */}
      <div className="h-[50px] bg-white border-b border-[#e2e0d8] flex items-center px-[18px] gap-3 flex-shrink-0">
        {/* Logo */}
        <div className="text-[14px] font-bold flex items-center gap-2">
          <div className="w-[22px] h-[22px] bg-[#534AB7] rounded-[5px] grid place-items-center text-white text-[10px] font-bold">
            Hi
          </div>
          HiPo Identification System
        </div>

        {/* Separator */}
        <div className="w-px h-[22px] bg-[#e2e0d8]" />

        {/* Role pills */}
        <div className="flex gap-1">
          {currentUser.roles.map(role => {
            const c = roleBadgeColors[role] || { bg: '#e2e0d8', text: '#5a5955' };
            return (
              <span
                key={role}
                className="px-[7px] py-[2px] rounded-[10px] text-[10px] font-semibold"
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
            <div className="font-medium">{capitalize(currentUser.name)}</div>
            <div className="text-[#8a8880] text-[11px]">{currentUser.email || currentUser.businessUnit || ''}</div>
          </div>
          <div className="w-px h-[22px] bg-[#e2e0d8]" />
          <button
            onClick={logout}
            className="inline-flex items-center gap-[6px] px-3 py-[5px] rounded-[6px] text-[12px] font-medium bg-white text-[#5a5955] border border-[#d0cec5] hover:border-[#534AB7] hover:text-[#534AB7] transition-all cursor-pointer"
          >
            Sign out
          </button>
        </div>
      </div>

      {/* Shell: Sidebar + Main */}
      <div className="flex flex-1 overflow-hidden">
        <Sidebar />
        <main className="flex-1 overflow-y-auto p-6">
          <PageComponent />
        </main>
      </div>

      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-5 right-5 text-white px-[18px] py-[10px] rounded-lg text-[13px] z-[9999] max-w-[320px] shadow-lg"
          style={{
            background: toast.type === 'warn' ? 'var(--amber-t)' : 'var(--text)',
            animation: 'toastIn 0.3s ease-out',
          }}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}
