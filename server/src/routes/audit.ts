// ═══════════════════════════════════════════════════════════
// HiPo Server — Audit Log Routes
// ═══════════════════════════════════════════════════════════

import { Router, Request, Response } from 'express';
import { requireAuth, getScopedEmpIds } from '../middleware/auth.js';
import { query } from '../db/connection.js';

const router = Router();

/**
 * GET /api/audit
 * Returns the audit log scoped to the user's visible employees.
 * Query params: ?limit=100&offset=0
 */
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!req.user) { res.status(401).json({ error: 'Not authenticated' }); return; }

    const limit = Math.min(parseInt(req.query.limit as string) || 100, 500);
    const offset = parseInt(req.query.offset as string) || 0;

    const scopedIds = await getScopedEmpIds(req.user);

    // Also include entries by the current user
    const result = await query(
      `SELECT * FROM audit_log
       WHERE target_emp_id = ANY($1) OR by_emp_id = $2
       ORDER BY created_at DESC
       LIMIT $3 OFFSET $4`,
      [scopedIds, req.user.empId, limit, offset]
    );

    const entries = result.rows.map(r => ({
      id: r.id,
      action: r.action,
      byEmpId: r.by_emp_id,
      byName: r.by_name,
      byRole: r.by_role,
      targetEmpId: r.target_emp_id,
      targetEmpName: r.target_emp_name,
      detail: r.detail,
      originalDecision: r.original_decision || '',
      newDecision: r.new_decision || '',
      createdAt: r.created_at,
    }));

    res.json(entries);
  } catch (err: any) {
    console.error('GET /audit error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
