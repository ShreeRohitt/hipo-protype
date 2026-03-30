// ═══════════════════════════════════════════════════════════
// HiPo Server — Override Routes
// ═══════════════════════════════════════════════════════════

import { Router, Request, Response } from 'express';
import { requireAuth, requireRole, getScopedEmpIds } from '../middleware/auth.js';
import { query } from '../db/connection.js';
import { getWorkflowRecordForEmployee } from '../lib/workflow.js';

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
router.post('/', requireAuth, requireRole('Manager', 'Skip_Manager', 'BU_Head', 'BUHR'), async (req: Request, res: Response) => {
  try {
    if (!req.user) { res.status(401).json({ error: 'Not authenticated' }); return; }

    const { empId, overrideType, decision, justification } = req.body;

    if (!empId || !overrideType || !decision) {
      res.status(400).json({ error: 'empId, overrideType, and decision are required' });
      return;
    }

    if (!['HiPo', 'Not HiPo'].includes(decision)) {
      res.status(400).json({ error: 'Decision must be HiPo or Not HiPo' });
      return;
    }

    // Validate override type against user role
    const roleTypeMap: Record<string, string[]> = {
      manager: ['Manager'],
      skip_manager: ['Skip_Manager'],
      bu_head: ['BU_Head', 'BUHR'],
    };

    const allowedRoles = roleTypeMap[overrideType];
    if (!allowedRoles || !req.user.roles.some(r => allowedRoles.includes(r))) {
      res.status(403).json({ error: 'Your role cannot create this override type' });
      return;
    }

    const workflowRecord = await getWorkflowRecordForEmployee(req.user, empId, getScopedEmpIds);
    if (!workflowRecord) {
      res.status(403).json({ error: 'Employee not in your scope' });
      return;
    }

    const existingSkip = await query('SELECT id FROM overrides WHERE emp_id = $1 AND override_type = $2', [empId, 'skip_manager']);
    const existingBuHead = await query('SELECT id FROM overrides WHERE emp_id = $1 AND override_type = $2', [empId, 'bu_head']);

    if (overrideType === 'manager') {
      if (!workflowRecord.teamLocked) {
        res.status(400).json({ error: 'Manager decisions are allowed only after the full team is locked' });
        return;
      }
      if (existingSkip.rows.length > 0 || existingBuHead.rows.length > 0) {
        res.status(400).json({ error: 'Manager decisions cannot change after downstream review has started' });
        return;
      }
    }

    if (overrideType === 'skip_manager') {
      if (!workflowRecord.teamDecisionReady) {
        res.status(400).json({ error: 'Skip review opens only after the manager team is fully locked' });
        return;
      }
      if (existingBuHead.rows.length > 0) {
        res.status(400).json({ error: 'Skip manager decisions cannot change after BU Head review has started' });
        return;
      }
    }

    if (overrideType === 'bu_head') {
      if (!workflowRecord.teamDecisionReady) {
        res.status(400).json({ error: 'BU Head review opens after the manager team is fully locked' });
        return;
      }
      if (workflowRecord.skipRequired && !workflowRecord.skipReviewComplete) {
        res.status(400).json({ error: 'BU Head review opens only after skip review is complete for this team' });
        return;
      }
      // S10: If BU Head is also a Manager, they must lock their own team first
      if (req.user.roles.includes('Manager')) {
        const unlockedResult = await query(
          `SELECT COUNT(*) as cnt FROM employees e
           LEFT JOIN ratings r ON e.emp_id = r.emp_id
           WHERE e.manager_emp_id = $1 AND (r.locked IS NULL OR r.locked = FALSE)`,
          [req.user.empId]
        );
        if (parseInt(unlockedResult.rows[0].cnt) > 0) {
          res.status(400).json({ error: 'Complete and lock your own team ratings before submitting BU Head overrides' });
          return;
        }
      }
    }

    const normalizedJustification = String(justification ?? '').trim();
    if (overrideType !== 'skip_manager') {
      if (!normalizedJustification) {
        res.status(400).json({ error: 'Justification is required' });
        return;
      }
    }
    if (overrideType === 'skip_manager') {
      const sameAsManager = workflowRecord.managerDecision === decision;
      if (!sameAsManager && !normalizedJustification) {
        res.status(400).json({ error: 'Justification is required when changing the manager decision' });
        return;
      }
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
      [empId, overrideType, req.user.empId, req.user.name, decision, normalizedJustification]
    );

    const r = result.rows[0];

    // C3: Capture original decision before this override
    let originalDecision = '';
    if (overrideType === 'manager') {
      originalDecision = workflowRecord.systemDecision;
    } else if (overrideType === 'skip_manager') {
      originalDecision = workflowRecord.managerDecision;
    } else if (overrideType === 'bu_head') {
      originalDecision = workflowRecord.skipDecision || workflowRecord.managerDecision;
    }

    // Audit
    try {
      await query(
        `INSERT INTO audit_log (action, by_emp_id, by_name, by_role, target_emp_id, target_emp_name, detail, original_decision, new_decision)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
        [
          `${overrideType} Override`,
          req.user.empId,
          req.user.name,
          req.user.roles[0],
          empId,
          workflowRecord.name,
          normalizedJustification || null,
          originalDecision,
          decision,
        ]
      );
    } catch (auditErr: any) {
      if (!/original_decision|new_decision/i.test(String(auditErr?.message || ''))) {
        throw auditErr;
      }
      await query(
        `INSERT INTO audit_log (action, by_emp_id, by_name, by_role, target_emp_id, target_emp_name, detail)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          `${overrideType} Override`,
          req.user.empId,
          req.user.name,
          req.user.roles[0],
          empId,
          workflowRecord.name,
          normalizedJustification || null,
        ]
      );
    }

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

    const workflowRecord = await getWorkflowRecordForEmployee(req.user, ov.emp_id, getScopedEmpIds);
    if (!workflowRecord) {
      res.status(403).json({ error: 'Employee not in your scope' });
      return;
    }

    // Only creator or higher role can delete
    if (ov.by_emp_id !== req.user.empId && !req.user.roles.includes('BU_Head')) {
      res.status(403).json({ error: 'Not authorised to remove this override' });
      return;
    }

    if (ov.override_type === 'manager' && (workflowRecord.skipOverrideId || workflowRecord.buHeadOverrideId)) {
      res.status(400).json({ error: 'Manager decisions cannot be removed after downstream review has started' });
      return;
    }

    if (ov.override_type === 'skip_manager' && workflowRecord.buHeadOverrideId) {
      res.status(400).json({ error: 'Skip manager decisions cannot be removed after BU Head review has started' });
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
