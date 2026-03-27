// ═══════════════════════════════════════════════════════════
// HiPo Server — Override Routes
// ═══════════════════════════════════════════════════════════

import { Router, Request, Response } from 'express';
import { requireAuth, getScopedEmpIds } from '../middleware/auth.js';
import { query } from '../db/connection.js';

const router = Router();

/**
 * GET /api/overrides
 * Returns all overrides in the user's scope.
 */
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!req.user) { res.status(401).json({ error: 'Not authenticated' }); return; }

    const scopedIds = await getScopedEmpIds(req.user);
    if (scopedIds.length === 0) { res.json([]); return; }

    const result = await query(
      `SELECT * FROM overrides WHERE emp_id = ANY($1) ORDER BY created_at DESC`,
      [scopedIds]
    );

    const overrides = result.rows.map(r => ({
      id: r.id,
      empId: r.emp_id,
      overrideType: r.override_type,
      byEmpId: r.by_emp_id,
      byName: r.by_name,
      decision: r.decision,
      justification: r.justification,
      createdAt: r.created_at,
    }));

    res.json(overrides);
  } catch (err: any) {
    console.error('GET /overrides error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/overrides
 * Create an override. Body: { empId, overrideType, decision, justification }
 * - Manager can create 'manager' overrides
 * - Skip_Manager can create 'skip_manager' overrides
 * - BU_Head can create 'bu_head' overrides
 */
router.post('/', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!req.user) { res.status(401).json({ error: 'Not authenticated' }); return; }

    const { empId, overrideType, decision, justification } = req.body;

    if (!empId || !overrideType || !decision || !justification) {
      res.status(400).json({ error: 'empId, overrideType, decision, and justification are all required' });
      return;
    }

    // Validate override type against user role
    const roleTypeMap: Record<string, string[]> = {
      manager: ['Manager'],
      skip_manager: ['Skip_Manager'],
      bu_head: ['BU_Head'],
    };

    const allowedRoles = roleTypeMap[overrideType];
    if (!allowedRoles || !req.user.roles.some(r => allowedRoles.includes(r))) {
      res.status(403).json({ error: 'Your role cannot create this override type' });
      return;
    }

    // Verify employee is in scope
    const scopedIds = await getScopedEmpIds(req.user);
    if (!scopedIds.includes(empId)) {
      res.status(403).json({ error: 'Employee not in your scope' });
      return;
    }

    // Upsert override (one per emp_id + override_type)
    const result = await query(
      `INSERT INTO overrides (emp_id, override_type, by_emp_id, by_name, decision, justification)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (emp_id, override_type) DO UPDATE SET
         decision = $5,
         justification = $6,
         by_emp_id = $3,
         by_name = $4,
         created_at = NOW()
       RETURNING *`,
      [empId, overrideType, req.user.empId, req.user.name, decision, justification]
    );

    const r = result.rows[0];

    // Audit
    await query(
      `INSERT INTO audit_log (action, by_emp_id, by_name, by_role, target_emp_id, detail)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        `${overrideType} Override`,
        req.user.empId,
        req.user.name,
        req.user.roles[0],
        empId,
        `${decision} — "${justification}"`,
      ]
    );

    res.json({
      id: r.id,
      empId: r.emp_id,
      overrideType: r.override_type,
      byEmpId: r.by_emp_id,
      byName: r.by_name,
      decision: r.decision,
      justification: r.justification,
      createdAt: r.created_at,
    });
  } catch (err: any) {
    console.error('POST /overrides error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * DELETE /api/overrides/:id
 * Remove an override. Only the creator or a higher-role user can remove.
 */
router.delete('/:id', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!req.user) { res.status(401).json({ error: 'Not authenticated' }); return; }

    const { id } = req.params;

    const existing = await query('SELECT * FROM overrides WHERE id = $1', [id]);
    if (existing.rows.length === 0) {
      res.status(404).json({ error: 'Override not found' });
      return;
    }

    const ov = existing.rows[0];

    // Only creator or higher role can delete
    if (ov.by_emp_id !== req.user.empId && !req.user.roles.includes('BU_Head')) {
      res.status(403).json({ error: 'Not authorised to remove this override' });
      return;
    }

    await query('DELETE FROM overrides WHERE id = $1', [id]);

    // Audit
    await query(
      `INSERT INTO audit_log (action, by_emp_id, by_name, by_role, target_emp_id, detail)
       VALUES ('Remove Override', $1, $2, $3, $4, $5)`,
      [req.user.empId, req.user.name, req.user.roles[0], ov.emp_id, `Removed ${ov.override_type} override`]
    );

    res.json({ message: 'Override removed' });
  } catch (err: any) {
    console.error('DELETE /overrides/:id error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
