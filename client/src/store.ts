// ═══════════════════════════════════════════════════════════
// HiPo Identification System — Zustand Global State (API Connected)
// ═══════════════════════════════════════════════════════════

import { create } from 'zustand';
import { Employee, Rating, Override, AuditEntry, RoleName, CompetencyKey, WorkflowRecord } from './types';
import { calcScore } from './scoring';
import { api } from './api';

// ── Current user context ──

export interface UserContext {
  empId: string;
  name: string;
  email: string;
  roles: RoleName[];
  businessUnit: string;
  sector: string;
  mgrIds: string[];
  isManager: boolean;
  isSkip: boolean;
  isBuHead: boolean;
  isBuhr: boolean;
  primaryRole: RoleName;
  myEmps: Employee[];
  skipEmps: Employee[];
  buEmps: Employee[];
  hrEmps: Employee[];
}

// ── Toast state ──

interface Toast {
  message: string;
  type: 'info' | 'warn';
  id: number;
}

// ── Store ──

interface HiPoStore {
  // Data
  employees: Employee[];
  currentUser: UserContext | null;
  ratings: Record<string, Rating>;
  mgrOverrides: Record<string, Override>;
  skipOverrides: Record<string, Override>;
  buOverrides: Record<string, Override>;
  workflowRecords: Record<string, WorkflowRecord>;
  auditLog: AuditEntry[];
  activePage: string;
  isDataLoaded: boolean;
  showRoleGuide: boolean;

  // UI state
  toast: Toast | null;

  // Actions
  login: (userPayload: any) => void;
  logout: () => void;
  fetchInitialData: () => Promise<void>;
  
  setRating: (empId: string, key: CompetencyKey, value: number) => Promise<void>;
  lockRating: (empId: string) => Promise<void>;
  lockAll: () => Promise<void>;
  
  saveMgrOverride: (empId: string, decision: string, justification: string) => Promise<void>;
  removeMgrOverride: (empId: string, id?: number) => Promise<void>;
  
  saveSkipDecision: (empId: string, decision: string, note: string) => Promise<void>;
  removeSkipDecision: (empId: string, id?: number) => Promise<void>;
  saveSkipRanking: (managerEmpId: string, rankings: Array<{ empId: string; rankPosition: number; note?: string }>) => Promise<void>;
  saveSkipReviewScores: (managerEmpId: string, scores: Array<{ empId: string; act: number; adapt: number; align: number; anticipate: number }>) => Promise<void>;
  
  saveBuOverride: (empId: string, decision: string, justification: string) => Promise<void>;
  removeBuOverride: (empId: string, id?: number) => Promise<void>;
  
  setActivePage: (page: string) => void;
  dismissRoleGuide: () => void;
  showToast: (message: string, type?: 'info' | 'warn') => void;
  addAuditEntry: (action: string, targetEmpId: string, detail: string) => void;
}

let toastId = 0;

function normalizeId(value: unknown): string {
  return String(value ?? '').trim().replace(/\.0+$/, '');
}

function collectHierarchyEmployees(managerIds: string[], employees: Employee[]) {
  const roots = managerIds.map(normalizeId).filter(Boolean);
  if (!roots.length) return [];

  const byManager = new Map<string, Employee[]>();
  for (const employee of employees) {
    const managerId = normalizeId(employee.managerEmpId);
    if (!managerId) continue;
    const existing = byManager.get(managerId) || [];
    existing.push(employee);
    byManager.set(managerId, existing);
  }

  const collectedIds = new Set<string>();
  const collected: Employee[] = [];
  const queue = [...roots];

  while (queue.length) {
    const currentManagerId = queue.shift()!;
    const directs = byManager.get(currentManagerId) || [];
    for (const employee of directs) {
      const empId = normalizeId(employee.empId);
      if (collectedIds.has(empId)) continue;
      collectedIds.add(empId);
      collected.push(employee);
      queue.push(empId);
    }
  }

  return collected;
}

export const useStore = create<HiPoStore>((set, get) => ({
  employees: [],
  currentUser: null,
  ratings: {},
  mgrOverrides: {},
  skipOverrides: {},
  buOverrides: {},
  workflowRecords: {},
  auditLog: [],
  activePage: 'rating',
  toast: null,
  isDataLoaded: false,
  showRoleGuide: false,

  login: (payload) => {
    // Map JWT payload to UserContext structure
    const rawRoles = payload.roles || '';
    const roles = (typeof rawRoles === 'string' 
      ? rawRoles.replace(/^{|}$/g, '').replace(/"/g, '').split(/[,|]/).map(r => r.trim()).filter(Boolean) 
      : rawRoles) as RoleName[];
      
    const rawMgrIds = payload.managesManagerIds || payload.mgrIds || '';
    const mgrIds = typeof rawMgrIds === 'string' 
      ? rawMgrIds.replace(/^{|}$/g, '').replace(/"/g, '').split(',').map(id => id.trim()).filter(Boolean) 
      : rawMgrIds;

    const ctx: UserContext = {
      empId: payload.empId,
      name: payload.name,
      email: payload.email,
      roles,
      businessUnit: payload.businessUnit || '',
      sector: payload.sector || '',
      mgrIds,
      isManager: roles.some(r => /^manager$/i.test(r)),
      isSkip: roles.some(r => /skip/i.test(r)),
      isBuHead: roles.some(r => /bu.?head/i.test(r)),
      isBuhr: roles.some(r => /^buhr$/i.test(r)),
      primaryRole: roles[0],
      myEmps: [],
      skipEmps: [],
      buEmps: [],
      hrEmps: [],
    };

    const defaultPage = ctx.isManager ? 'rating' : ctx.isSkip ? 'skip' : (ctx.isBuHead || ctx.isBuhr) ? 'buhead' : 'dashboard';

    set({ currentUser: ctx, activePage: defaultPage, isDataLoaded: false, showRoleGuide: true });
    get().fetchInitialData();
  },

  logout: async () => {
    try { await api.logout(); } catch { /* ignore */ }
    localStorage.removeItem('hipo_token');
    set({
      currentUser: null,
      employees: [],
        ratings: {},
        mgrOverrides: {},
        skipOverrides: {},
        buOverrides: {},
        workflowRecords: {},
        isDataLoaded: false,
        showRoleGuide: false
    });
  },

  fetchInitialData: async () => {
    try {
      const { currentUser } = get();
      if (!currentUser) return;

      const [emps, apiRatings, apiOverrides, apiAudit, apiWorkflow] = await Promise.all([
        api.getEmployees(),
        api.getRatings(),
        api.getOverrides(),
        api.getAudit(),
        api.getWorkflowRecords()
      ]);

      // Distribute employees based on user context
      const myEmps = [];
      const skipEmps = [];
      const buEmps = [];
      const hrEmps = [];

      for (const e of emps) {
        if (currentUser.isManager && e.managerEmpId === currentUser.empId) myEmps.push(e);
        if (currentUser.isSkip && currentUser.mgrIds.includes(e.managerEmpId)) skipEmps.push(e);
        if (currentUser.isBuhr) {
          hrEmps.push(e);
        }
      }

      if (currentUser.isBuHead) {
        if (currentUser.mgrIds.length) {
          buEmps.push(...collectHierarchyEmployees(currentUser.mgrIds, emps));
        } else {
          for (const e of emps) {
            if (e.businessUnit === currentUser.businessUnit || e.sector === currentUser.businessUnit) {
              buEmps.push(e);
            }
          }
        }
      }

      // Map ratings
      const ratingsMap: Record<string, Rating> = {};
      apiRatings.forEach((r: any) => {
        ratingsMap[r.empId] = r;
      });

      // Map overrides
      const mgrOv: Record<string, Override> = {};
      const skipOv: Record<string, Override> = {};
      const buOv: Record<string, Override> = {};
      apiOverrides.forEach((ov: any) => {
        if (ov.overrideType === 'manager') mgrOv[ov.empId] = ov;
        if (ov.overrideType === 'skip_manager') skipOv[ov.empId] = ov;
        if (ov.overrideType === 'bu_head') buOv[ov.empId] = ov;
      });

      const workflowMap: Record<string, WorkflowRecord> = {};
      apiWorkflow.forEach((record: WorkflowRecord) => {
        workflowMap[record.empId] = record;
      });

      set({
        employees: emps,
        currentUser: { ...currentUser, myEmps, skipEmps, buEmps, hrEmps },
        ratings: ratingsMap,
        mgrOverrides: mgrOv,
        skipOverrides: skipOv,
        buOverrides: buOv,
        workflowRecords: workflowMap,
        auditLog: apiAudit,
        isDataLoaded: true
      });
    } catch (err: any) {
      console.error('Failed to fetch initial data:', err);
      get().showToast('Failed to load data from server.', 'warn');
    }
  },

  setRating: async (empId, key, value) => {
    const { ratings, currentUser } = get();
    const existing = ratings[empId] || {
      empId,
      ratedByEmpId: currentUser?.empId || '',
      act: null, adapt: null, align: null, anticipate: null,
      score: null, locked: false, lockedAt: null, isEmergingTalent: false,
    };
    if (existing.locked) return;

    const keyMap: Record<CompetencyKey, keyof Pick<Rating, 'act' | 'adapt' | 'align' | 'anticipate'>> = {
      ACT: 'act', ADAPT: 'adapt', ALIGN: 'align', ANTICIPATE: 'anticipate',
    };
    const dbKey = keyMap[key];
    
    // Optimistic update
    const updated = { ...existing, [dbKey]: value };
    updated.score = calcScore(updated);
    set({ ratings: { ...ratings, [empId]: updated } });

    // API Call — send all existing competency values so the server can compute the score
    try {
      await api.saveRating({
        empId,
        act: updated.act ?? undefined,
        adapt: updated.adapt ?? undefined,
        align: updated.align ?? undefined,
        anticipate: updated.anticipate ?? undefined,
      });
    } catch (err: any) {
      get().showToast('Failed to save assessment: ' + err.message, 'warn');
      // Revert optimism if needed (complex, ignored for now)
    }
  },

  lockRating: async (empId) => {
    const { employees, ratings } = get();
    const r = ratings[empId];
    if (!r || r.act == null || r.adapt == null || r.align == null || r.anticipate == null) return;
    
    try {
      const result = await api.lockRating(empId);
      get().showToast(`Saved and Locked successfully`);
      const updated = { ...r, locked: true, lockedAt: result.lockedAt, score: result.score };
      set({ ratings: { ...ratings, [empId]: updated } });
      await get().fetchInitialData();
    } catch (err: any) {
      get().showToast('Failed to lock assessment: ' + err.message, 'warn');
    }
  },

  lockAll: async () => {
    const { ratings, currentUser } = get();
    if (!currentUser) return;
    const emps = currentUser.myEmps || [];

    if (!emps.length) {
      get().showToast('No employees available to lock.', 'warn');
      return;
    }

    const incomplete = emps.filter(e => {
      const r = ratings[e.empId];
      return !r || r.act == null || r.adapt == null || r.align == null || r.anticipate == null;
    });
    if (incomplete.length > 0) {
      get().showToast(`Rate all employees before locking. ${incomplete.length} employee(s) still incomplete.`, 'warn');
      return;
    }

    const pendingLocks = emps.filter(e => !ratings[e.empId]?.locked);
    if (pendingLocks.length === 0) {
      get().showToast('All team assessments are already locked.');
      return;
    }

    let successCount = 0;
    const updated = { ...ratings };
    
    for (const e of pendingLocks) {
      const r = updated[e.empId];
      if (r && !r.locked && r.act != null && r.adapt != null && r.align != null && r.anticipate != null) {
        try {
          const res = await api.lockRating(e.empId);
          updated[e.empId] = { ...r, locked: true, lockedAt: res.lockedAt, score: res.score };
          successCount++;
        } catch (err) {
          console.error(`Failed to lock ${e.empId}`);
        }
      }
    }
    set({ ratings: updated });
    get().showToast(`Successfully locked ${successCount} assessment(s).`);
    await get().fetchInitialData();
  },

  saveMgrOverride: async (empId, decision, justification) => {
    const { mgrOverrides, currentUser } = get();
    if (!currentUser || !justification || !justification.trim()) {
      get().showToast('Justification is required.', 'warn');
      return;
    }
    
    try {
        const res = await api.saveOverride({ empId, overrideType: 'manager', decision, justification });
        set({ mgrOverrides: { ...mgrOverrides, [empId]: res } });
        get().showToast('Override saved to database.');
        await get().fetchInitialData();
    } catch(err: any) {
        get().showToast('Failed to save override: ' + err.message, 'warn');
    }
  },

  removeMgrOverride: async (empId, id) => {
    if (id) await api.deleteOverride(id);
    const { mgrOverrides } = get();
    const updated = { ...mgrOverrides };
    delete updated[empId];
    set({ mgrOverrides: updated });
    get().showToast('Override removed.');
    await get().fetchInitialData();
  },

  saveSkipDecision: async (empId, decision, note) => {
    const { skipOverrides, currentUser, workflowRecords } = get();
    if (!currentUser) return;
    const record = workflowRecords[empId];
    const changesManagerDecision = !!record && record.managerDecision !== decision;
    if (changesManagerDecision && !note.trim()) {
      get().showToast('Justification is mandatory when skip changes the manager decision.', 'warn');
      return;
    }
    
    try {
      const res = await api.saveOverride({ empId, overrideType: 'skip_manager', decision, justification: note.trim() });
      set({ skipOverrides: { ...skipOverrides, [empId]: res } });
      get().showToast('Decision saved to database.');
      await get().fetchInitialData();
    } catch(err: any) {
        get().showToast('Failed to save decision: ' + err.message, 'warn');
    }
  },

  removeSkipDecision: async (empId, id) => {
    if (id) await api.deleteOverride(id);
    const { skipOverrides } = get();
    const updated = { ...skipOverrides };
    delete updated[empId];
    set({ skipOverrides: updated });
    await get().fetchInitialData();
  },

  saveSkipRanking: async (managerEmpId, rankings) => {
    try {
      await api.saveSkipRanking(managerEmpId, rankings);
      get().showToast('Skip ranking saved.');
      await get().fetchInitialData();
    } catch (err: any) {
      get().showToast('Failed to save skip ranking: ' + err.message, 'warn');
    }
  },

  saveSkipReviewScores: async (managerEmpId, scores) => {
    try {
      await api.saveSkipReviewScores(managerEmpId, scores);
      get().showToast('Skip score calibration saved.');
      await get().fetchInitialData();
    } catch (err: any) {
      get().showToast('Failed to save skip score calibration: ' + err.message, 'warn');
    }
  },

  saveBuOverride: async (empId, decision, justification) => {
    const { buOverrides, currentUser } = get();
    if (!currentUser || !decision) return;
    
    try {
      const res = await api.saveOverride({ empId, overrideType: 'bu_head', decision, justification });
      set({ buOverrides: { ...buOverrides, [empId]: res } });
      get().showToast('BU Head decision saved');
      await get().fetchInitialData();
    } catch(err: any) {
      get().showToast('Failed to save override: ' + err.message, 'warn');
    }
  },

  removeBuOverride: async (empId, id) => {
    if (id) await api.deleteOverride(id);
    const { buOverrides } = get();
    const updated = { ...buOverrides };
    delete updated[empId];
    set({ buOverrides: updated });
    get().showToast('Override removed.');
    await get().fetchInitialData();
  },

  setActivePage: (page) => set({ activePage: page }),

  dismissRoleGuide: () => set({ showRoleGuide: false }),

  showToast: (message, type = 'info') => {
    const id = ++toastId;
    set({ toast: { message, type, id } });
    setTimeout(() => {
      const { toast } = get();
      if (toast?.id === id) set({ toast: null });
    }, 3200);
  },

  addAuditEntry: (action, targetEmpId, detail) => {
    // With backend API, auditing happens on the server during the POST requests.
    // We optionally keep this internal array for local dashboard UI rendering if needed.
    const { auditLog, currentUser, employees } = get();
    if (!currentUser) return;
    const emp = employees.find(e => e.empId === targetEmpId);
    set({
      auditLog: [...auditLog, {
        action,
        byEmpId: currentUser.empId,
        byName: currentUser.name,
        byRole: currentUser.roles[0],
        targetEmpId: targetEmpId,
        targetEmpName: emp?.name || targetEmpId,
        detail,
        createdAt: new Date().toLocaleString('en-IN'),
      }],
    });
  },
}));
