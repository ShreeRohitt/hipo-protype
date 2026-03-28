// ═══════════════════════════════════════════════════════════
// HiPo Identification System — Constants & Competency Data
// ═══════════════════════════════════════════════════════════

import { Competency, CompetencyKey, BarsScale, NavItem } from './types';

// ── Competency Definitions ──

export const COMPETENCIES: Record<CompetencyKey, Competency> = {
  ACT: {
    key: 'ACT',
    label: 'Act',
    fullName: 'Act — Delivery & Accountability',
    question: 'How effectively does this employee deliver results through execution, decision-making, and accountability?',
    weight: 0.20,
    color: 'var(--purple)',
    colorHex: '#534AB7',
  },
  ADAPT: {
    key: 'ADAPT',
    label: 'Adapt',
    fullName: 'Adapt — Agility & Innovation',
    question: 'How effectively does this employee solve problems, adapt to change, and drive continuous improvement?',
    weight: 0.30,
    color: 'var(--teal)',
    colorHex: '#0F6E56',
  },
  ALIGN: {
    key: 'ALIGN',
    label: 'Align',
    fullName: 'Align — Collaboration & Direction',
    question: 'How effectively does this employee align with team goals, collaborate cross-functionally, and embody organizational values?',
    weight: 0.30,
    color: 'var(--amber)',
    colorHex: '#BA7517',
  },
  ANTICIPATE: {
    key: 'ANTICIPATE',
    label: 'Anticipate',
    fullName: 'Anticipate — Foresight & Strategy',
    question: 'How effectively does this employee anticipate future challenges, demonstrate learning agility, and think ahead of the curve?',
    weight: 0.20,
    color: 'var(--coral)',
    colorHex: '#993C1D',
  },
};

export const COMPETENCY_KEYS: CompetencyKey[] = ['ACT', 'ADAPT', 'ALIGN', 'ANTICIPATE'];

// ── BARS Anchors ──

export const BARS: BarsScale = {
  ACT: {
    1: { level: 1, label: 'Limited', description: 'Struggles to meet commitments; decisions delayed; accountability needs reminders.' },
    2: { level: 2, label: 'Basic', description: 'Delivers inconsistently; decisions not always timely or data-backed.' },
    3: { level: 3, label: 'Proficient', description: 'Consistently meets quality, cost, and delivery expectations; makes timely, data-based decisions; clearly owns outcomes.' },
    4: { level: 4, label: 'Exceptional', description: 'Delivers at scale; high-quality decisions under ambiguity; builds execution norms that lift team performance.' },
  },
  ADAPT: {
    1: { level: 1, label: 'Limited', description: 'Struggles to adjust when priorities change; persists with failing approaches.' },
    2: { level: 2, label: 'Basic', description: 'Adjusts with guidance; solutions often surface-level.' },
    3: { level: 3, label: 'Proficient', description: 'Adjusts quickly; proposes practical improvements; learns from feedback.' },
    4: { level: 4, label: 'Exceptional', description: 'Drives innovation; leads change with confidence; creates environment of continuous improvement.' },
  },
  ALIGN: {
    1: { level: 1, label: 'Limited', description: 'Works in isolation; rarely collaborates; may undermine team direction.' },
    2: { level: 2, label: 'Basic', description: 'Participates when directed; keeps information in silos.' },
    3: { level: 3, label: 'Proficient', description: 'Actively collaborates cross-functionally; aligns work with team goals; models org values.' },
    4: { level: 4, label: 'Exceptional', description: 'Builds coalitions; removes silos; galvanises others around shared goals; shapes culture positively.' },
  },
  ANTICIPATE: {
    1: { level: 1, label: 'Limited', description: 'Rarely looks ahead; reactive; misses early warning signs.' },
    2: { level: 2, label: 'Basic', description: 'Reacts after changes occur; limited foresight.' },
    3: { level: 3, label: 'Proficient', description: 'Anticipates risks; flags issues early; acquires skills for future needs.' },
    4: { level: 4, label: 'Exceptional', description: 'Strategic foresight; identifies trends others miss; prepares team for future scenarios.' },
  },
};

// ── Navigation Items ──

export const NAV_ITEMS: NavItem[] = [
  { id: 'rating', icon: '✎', label: 'Rate Employees', roles: ['Manager'] },
  { id: 'results', icon: '◆', label: 'My Results', roles: ['Manager'] },
  { id: 'skip', icon: '✔', label: 'Review & Confirm', roles: ['Skip_Manager'] },
  { id: 'buhead', icon: '◈', label: 'Override & Finalise', roles: ['BU_Head'] },
  { id: 'dashboard', icon: '▦', label: 'Dashboard', roles: ['Skip_Manager', 'BU_Head', 'BUHR'] },
  { id: 'central', icon: '≡', label: 'Central Sheet', roles: ['Skip_Manager', 'BU_Head', 'BUHR'] },
  { id: 'overrides', icon: '⚠', label: 'Override Log', roles: ['Skip_Manager', 'BU_Head', 'BUHR'] },
  { id: 'bars', icon: '?', label: 'BARS Scale', roles: ['Manager', 'Skip_Manager', 'BU_Head', 'BUHR'] },
];

// ── Role Colors ──

export const ROLE_COLORS: Record<string, { bg: string; text: string }> = {
  Manager: { bg: '#EEEDFE', text: '#534AB7' },
  Skip_Manager: { bg: '#E1F5EE', text: '#0F6E56' },
  BU_Head: { bg: '#FAECE7', text: '#993C1D' },
  BUHR: { bg: '#FAEEDA', text: '#BA7517' },
};

export const ROLE_BADGE_CLASS: Record<string, string> = {
  Manager: 'bg-purple-light text-purple-dark',
  Skip_Manager: 'bg-teal-light text-teal-dark',
  'Skip Manager': 'bg-teal-light text-teal-dark',
  BU_Head: 'bg-coral-light text-coral-dark',
  'BU Head': 'bg-coral-light text-coral-dark',
  BUHR: 'bg-amber-light text-amber-dark',
};

// ── HiPo Threshold ──

export const HIPO_THRESHOLD_PCT = 0.25; // top 25% = HiPo
export const WATCH_MIN_SCORE = 2.5;
