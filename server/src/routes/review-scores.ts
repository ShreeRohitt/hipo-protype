import { Router, Request, Response } from 'express';
import { requireAuth, requireRole, getScopedEmpIds } from '../middleware/auth.js';
import { query } from '../db/connection.js';
import { calcWeightedScore } from '../lib/scoring.js';

const router = Router();

router.post('/skip-manager', requireAuth, requireRole('Skip_Manager'), async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const { managerEmpId, scores } = req.body as {
      managerEmpId?: string;
      scores?: Array<{
        empId: string;
        act: number;
        adapt: number;
        align: number;
        anticipate: number;
      }>;
    };

    if (!managerEmpId || !Array.isArray(scores) || scores.length === 0) {
      res.status(400).json({ error: 'managerEmpId and scores are required' });
      return;
    }

    const normalizedManagerId = String(managerEmpId).trim();
    if (!req.user.managesManagerIds.includes(normalizedManagerId)) {
      res.status(403).json({ error: 'Manager not in your skip scope' });
      return;
    }

    const scopedIds = await getScopedEmpIds(req.user);
    const teamResult = await query<{ emp_id: string }>(
      `SELECT emp_id
       FROM employees
       WHERE manager_emp_id = $1 AND emp_id = ANY($2)`,
      [normalizedManagerId, scopedIds]
    );

    const teamEmpIds = teamResult.rows.map(row => row.emp_id);
    if (!teamEmpIds.length) {
      res.status(400).json({ error: 'No employees found for that manager in your scope' });
      return;
    }

    const submittedIds = scores.map(item => String(item.empId || '').trim());
    const uniqueIds = new Set(submittedIds);
    if (uniqueIds.size !== teamEmpIds.length || teamEmpIds.some(empId => !uniqueIds.has(empId))) {
      res.status(400).json({ error: 'Scores must include every employee in the selected manager team exactly once' });
      return;
    }

    if (
      scores.some(item =>
        ![item.act, item.adapt, item.align, item.anticipate].every(value => Number.isInteger(value) && value >= 1 && value <= 4)
      )
    ) {
      res.status(400).json({ error: 'All competency scores must be integers between 1 and 4' });
      return;
    }

    await query('BEGIN');
    try {
      for (const item of scores) {
        const score = calcWeightedScore(item.act, item.adapt, item.align, item.anticipate);
        await query(
          `INSERT INTO review_scores
             (emp_id, review_type, reviewed_manager_emp_id, by_emp_id, by_name, act, adapt, align, anticipate, score)
           VALUES ($1, 'skip_manager', $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT (emp_id, review_type) DO UPDATE SET
             reviewed_manager_emp_id = EXCLUDED.reviewed_manager_emp_id,
             by_emp_id = EXCLUDED.by_emp_id,
             by_name = EXCLUDED.by_name,
             act = EXCLUDED.act,
             adapt = EXCLUDED.adapt,
             align = EXCLUDED.align,
             anticipate = EXCLUDED.anticipate,
             score = EXCLUDED.score,
             updated_at = NOW()`,
          [
            String(item.empId).trim(),
            normalizedManagerId,
            req.user.empId,
            req.user.name,
            item.act,
            item.adapt,
            item.align,
            item.anticipate,
            score,
          ]
        );
      }

      await query(
        `INSERT INTO audit_log (action, by_emp_id, by_name, by_role, target_emp_id, detail)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          'skip_manager Score Calibration',
          req.user.empId,
          req.user.name,
          req.user.roles[0],
          normalizedManagerId,
          `Saved calibrated scores for ${teamEmpIds.length} employees under manager ${normalizedManagerId}`,
        ]
      );

      await query('COMMIT');
    } catch (err) {
      await query('ROLLBACK');
      throw err;
    }

    res.json({ message: 'Skip score calibration saved' });
  } catch (err: any) {
    console.error('POST /review-scores/skip-manager error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
