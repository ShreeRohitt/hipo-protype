import { Router, Request, Response } from 'express';
import { requireAuth, requireRole, getScopedEmpIds } from '../middleware/auth.js';
import { query } from '../db/connection.js';

const router = Router();

router.post('/skip-manager', requireAuth, requireRole('Skip_Manager'), async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const { managerEmpId, rankings } = req.body as {
      managerEmpId?: string;
      rankings?: Array<{ empId: string; rankPosition: number; note?: string }>;
    };

    if (!managerEmpId || !Array.isArray(rankings) || rankings.length === 0) {
      res.status(400).json({ error: 'managerEmpId and rankings are required' });
      return;
    }

    const normalizedManagerId = String(managerEmpId).trim();
    if (!req.user.managesManagerIds.includes(normalizedManagerId)) {
      res.status(403).json({ error: 'Manager not in your skip scope' });
      return;
    }

    const scopedIds = await getScopedEmpIds(req.user);
    const teamResult = await query<{ emp_id: string; manager_emp_id: string | null }>(
      `SELECT emp_id, manager_emp_id
       FROM employees
       WHERE manager_emp_id = $1 AND emp_id = ANY($2)`,
      [normalizedManagerId, scopedIds]
    );

    const teamEmpIds = teamResult.rows.map(row => row.emp_id);
    if (!teamEmpIds.length) {
      res.status(400).json({ error: 'No employees found for that manager in your scope' });
      return;
    }

    const submittedIds = rankings.map(item => String(item.empId || '').trim());
    const uniqueIds = new Set(submittedIds);
    if (uniqueIds.size !== teamEmpIds.length || teamEmpIds.some(empId => !uniqueIds.has(empId))) {
      res.status(400).json({ error: 'Rankings must include every employee in the selected manager team exactly once' });
      return;
    }

    const uniquePositions = new Set(rankings.map(item => Number(item.rankPosition)));
    if (
      uniquePositions.size !== rankings.length ||
      rankings.some(item => !Number.isInteger(Number(item.rankPosition)) || Number(item.rankPosition) < 1)
    ) {
      res.status(400).json({ error: 'Rank positions must be unique positive integers' });
      return;
    }

    await query('BEGIN');
    try {
      await query(
        `DELETE FROM review_rankings
         WHERE review_type = 'skip_manager' AND reviewed_manager_emp_id = $1`,
        [normalizedManagerId]
      );

      for (const item of rankings) {
        await query(
          `INSERT INTO review_rankings
             (emp_id, review_type, reviewed_manager_emp_id, by_emp_id, by_name, rank_position, note)
           VALUES ($1, 'skip_manager', $2, $3, $4, $5, $6)`,
          [
            String(item.empId).trim(),
            normalizedManagerId,
            req.user.empId,
            req.user.name,
            Number(item.rankPosition),
            String(item.note || '').trim() || null,
          ]
        );
      }

      await query(
        `INSERT INTO audit_log (action, by_emp_id, by_name, by_role, target_emp_id, detail)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          'skip_manager Ranking Saved',
          req.user.empId,
          req.user.name,
          req.user.roles[0],
          normalizedManagerId,
          `Saved ranking order for ${teamEmpIds.length} employees under manager ${normalizedManagerId}`,
        ]
      );

      await query('COMMIT');
    } catch (err) {
      await query('ROLLBACK');
      throw err;
    }

    res.json({ message: 'Skip ranking saved' });
  } catch (err: any) {
    console.error('POST /review-rankings/skip-manager error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
