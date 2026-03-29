// ═══════════════════════════════════════════════════════════
// HiPo Server — JWT Auth Middleware
// ═══════════════════════════════════════════════════════════

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { query } from '../db/connection.js';

export interface AuthUser {
  empId: string;
  email: string;
  name: string;
  roles: string[];
  businessUnit: string;
  sector: string;
  managesManagerIds: string[];
}

// Extend Express Request
declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';

function normalizeId(value: unknown): string {
  return String(value ?? '').trim().replace(/\.0+$/, '');
}

async function getDescendantEmpIds(managerIds: string[]): Promise<string[]> {
  const normalizedRoots = managerIds.map(normalizeId).filter(Boolean);
  if (!normalizedRoots.length) return [];

  const result = await query<{ emp_id: string; manager_emp_id: string | null }>(
    'SELECT emp_id, manager_emp_id FROM employees'
  );

  const byManager = new Map<string, string[]>();
  for (const row of result.rows) {
    const managerId = normalizeId(row.manager_emp_id);
    const empId = normalizeId(row.emp_id);
    if (!managerId || !empId) continue;
    const existing = byManager.get(managerId) || [];
    existing.push(empId);
    byManager.set(managerId, existing);
  }

  const collected = new Set<string>();
  const queue = [...normalizedRoots];

  while (queue.length) {
    const currentManagerId = queue.shift()!;
    const directs = byManager.get(currentManagerId) || [];
    for (const empId of directs) {
      if (collected.has(empId)) continue;
      collected.add(empId);
      queue.push(empId);
    }
  }

  return [...collected];
}

/**
 * Verify JWT token from Authorization header.
 * Attaches decoded user to req.user.
 */
export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Missing or invalid Authorization header' });
    return;
  }

  const token = authHeader.slice(7);

  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AuthUser;
    req.user = decoded;
    next();
  } catch (err) {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
}

/**
 * Require specific role(s). Must be used AFTER requireAuth.
 */
export function requireRole(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const hasRole = req.user.roles.some(r => allowedRoles.includes(r));
    if (!hasRole) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }

    next();
  };
}

/**
 * Helper: get scoped employee emp_ids for the current user's role.
 * Returns an array of emp_ids this user is authorised to see.
 */
export async function getScopedEmpIds(user: AuthUser): Promise<string[]> {
  const roles = user.roles;
  let empIds: string[] = [];

  if (roles.includes('Manager')) {
    const result = await query(
      'SELECT emp_id FROM employees WHERE manager_emp_id = $1',
      [user.empId]
    );
    empIds.push(...result.rows.map(r => r.emp_id));
  }

  if (roles.includes('Skip_Manager')) {
    if (user.managesManagerIds.length > 0) {
      const result = await query(
        'SELECT emp_id FROM employees WHERE manager_emp_id = ANY($1)',
        [user.managesManagerIds]
      );
      empIds.push(...result.rows.map(r => r.emp_id));
    }
  }

  if (roles.includes('BU_Head')) {
    if (user.managesManagerIds.length > 0) {
      empIds.push(...await getDescendantEmpIds(user.managesManagerIds));
    } else {
      const result = await query(
        'SELECT emp_id FROM employees WHERE business_unit = $1 OR sector = $1',
        [user.businessUnit]
      );
      empIds.push(...result.rows.map(r => r.emp_id));
    }
  }

  if (roles.includes('BUHR')) {
    const result = await query('SELECT emp_id FROM employees');
    empIds.push(...result.rows.map(r => r.emp_id));
  }

  // Deduplicate
  return [...new Set(empIds)];
}
