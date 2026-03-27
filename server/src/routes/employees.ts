// ═══════════════════════════════════════════════════════════
// HiPo Server — Employee Routes
// ═══════════════════════════════════════════════════════════

import { Router, Request, Response } from 'express';
import { requireAuth, getScopedEmpIds } from '../middleware/auth.js';
import { query } from '../db/connection.js';

const router = Router();

/**
 * GET /api/employees
 * Returns employees scoped to the current user's role.
 */
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!req.user) { res.status(401).json({ error: 'Not authenticated' }); return; }

    const scopedIds = await getScopedEmpIds(req.user);

    if (scopedIds.length === 0) {
      res.json([]);
      return;
    }

    const result = await query(
      `SELECT * FROM employees WHERE emp_id = ANY($1) ORDER BY full_name`,
      [scopedIds]
    );

    // Map snake_case to camelCase for client
    const employees = result.rows.map(r => ({
      empId: r.emp_id,
      name: r.full_name,
      designation: r.designation,
      sector: r.sector,
      businessUnit: r.business_unit,
      function: r.function,
      managerName: r.manager_name,
      managerEmpId: r.manager_emp_id,
      email: r.email,
      tenure: parseFloat(r.tenure) || 0,
      tenureGroup: r.tenure_group,
      location: r.location,
      level: r.level,
    }));

    res.json(employees);
  } catch (err: any) {
    console.error('GET /employees error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/employees/:empId
 * Returns a single employee by emp_id.
 */
router.get('/:empId', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!req.user) { res.status(401).json({ error: 'Not authenticated' }); return; }

    const empId = Array.isArray(req.params.empId) ? req.params.empId[0] : req.params.empId;

    // Check scope
    const scopedIds = await getScopedEmpIds(req.user);
    if (!scopedIds.includes(empId)) {
      res.status(403).json({ error: 'Not authorised to view this employee' });
      return;
    }

    const result = await query('SELECT * FROM employees WHERE emp_id = $1', [empId]);

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Employee not found' });
      return;
    }

    const r = result.rows[0];
    res.json({
      empId: r.emp_id,
      name: r.full_name,
      designation: r.designation,
      sector: r.sector,
      businessUnit: r.business_unit,
      function: r.function,
      managerName: r.manager_name,
      managerEmpId: r.manager_emp_id,
      email: r.email,
      tenure: parseFloat(r.tenure) || 0,
      tenureGroup: r.tenure_group,
      location: r.location,
      level: r.level,
    });
  } catch (err: any) {
    console.error('GET /employees/:empId error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
