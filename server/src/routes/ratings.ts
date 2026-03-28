// ═══════════════════════════════════════════════════════════
// HiPo Server — Rating Routes
// ═══════════════════════════════════════════════════════════

import { Router, Request, Response } from 'express';
import { requireAuth, requireRole, getScopedEmpIds } from '../middleware/auth.js';
import { query } from '../db/connection.js';

const router = Router();

// Weights for score calculation
const WEIGHTS = { act: 0.20, adapt: 0.30, align: 0.30, anticipate: 0.20 };

function calcScore(act: number, adapt: number, align: number, anticipate: number): number {
  return Math.round((act * WEIGHTS.act + adapt * WEIGHTS.adapt + align * WEIGHTS.align + anticipate * WEIGHTS.anticipate) * 100) / 100;
}

/**
 * GET /api/ratings
 * Returns all ratings in the user's scope.
 */
router.get('/', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!req.user) { res.status(401).json({ error: 'Not authenticated' }); return; }

    const scopedIds = await getScopedEmpIds(req.user);
    if (scopedIds.length === 0) { res.json([]); return; }

    const result = await query(
      `SELECT * FROM ratings WHERE emp_id = ANY($1)`,
      [scopedIds]
    );

    const ratings = result.rows.map(r => ({
      empId: r.emp_id,
      ratedByEmpId: r.rated_by_emp_id,
      act: r.act,
      adapt: r.adapt,
      align: r.align,
      anticipate: r.anticipate,
      score: r.score ? parseFloat(r.score) : null,
      locked: r.locked,
      lockedAt: r.locked_at,
      isEmergingTalent: r.is_emerging_talent,
    }));

    res.json(ratings);
  } catch (err: any) {
    console.error('GET /ratings error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * GET /api/ratings/:empId
 * Returns the rating for a single employee.
 */
router.get('/:empId', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!req.user) { res.status(401).json({ error: 'Not authenticated' }); return; }

    const empId = Array.isArray(req.params.empId) ? req.params.empId[0] : req.params.empId;
    const scopedIds = await getScopedEmpIds(req.user);
    if (!scopedIds.includes(empId)) {
      res.status(403).json({ error: 'Not authorised to view this rating' });
      return;
    }
    const result = await query('SELECT * FROM ratings WHERE emp_id = $1', [empId]);

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Rating not found' });
      return;
    }

    const r = result.rows[0];
    res.json({
      empId: r.emp_id,
      ratedByEmpId: r.rated_by_emp_id,
      act: r.act,
      adapt: r.adapt,
      align: r.align,
      anticipate: r.anticipate,
      score: r.score ? parseFloat(r.score) : null,
      locked: r.locked,
      lockedAt: r.locked_at,
      isEmergingTalent: r.is_emerging_talent,
    });
  } catch (err: any) {
    console.error('GET /ratings/:empId error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/ratings
 * Create or update a rating. Body: { empId, act?, adapt?, align?, anticipate? }
 * Only managers can rate their direct reports.
 */
router.post('/', requireAuth, requireRole('Manager'), async (req: Request, res: Response) => {
  try {
    if (!req.user) { res.status(401).json({ error: 'Not authenticated' }); return; }

    const { empId } = req.body;
    const act = req.body.act ?? null;
    const adapt = req.body.adapt ?? null;
    const align = req.body.align ?? null;
    const anticipate = req.body.anticipate ?? null;

    if (!empId) {
      res.status(400).json({ error: 'empId is required' });
      return;
    }

    // Verify this employee is a direct report
    const empResult = await query(
      'SELECT emp_id FROM employees WHERE emp_id = $1 AND manager_emp_id = $2',
      [empId, req.user.empId]
    );
    if (empResult.rows.length === 0) {
      res.status(403).json({ error: 'You can only rate your direct reports' });
      return;
    }

    // Check if rating exists and is locked
    const existingResult = await query('SELECT locked FROM ratings WHERE emp_id = $1', [empId]);
    if (existingResult.rows.length > 0 && existingResult.rows[0].locked) {
      res.status(400).json({ error: 'Rating is locked and cannot be changed' });
      return;
    }

    // Calculate score if all 4 competencies are provided
    let score: number | null = null;
    if (act != null && adapt != null && align != null && anticipate != null) {
      score = calcScore(act, adapt, align, anticipate);
    }

    // Upsert rating
    const result = await query(
      `INSERT INTO ratings (emp_id, rated_by_emp_id, act, adapt, align, anticipate, score)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (emp_id) DO UPDATE SET
         act = COALESCE($3, ratings.act),
         adapt = COALESCE($4, ratings.adapt),
         align = COALESCE($5, ratings.align),
         anticipate = COALESCE($6, ratings.anticipate),
         score = $7,
         updated_at = NOW()
       WHERE ratings.locked = FALSE
       RETURNING *`,
      [empId, req.user.empId, act, adapt, align, anticipate, score]
    );

    if (result.rows.length === 0) {
      res.status(400).json({ error: 'Rating is locked' });
      return;
    }

    const r = result.rows[0];
    res.json({
      empId: r.emp_id,
      act: r.act,
      adapt: r.adapt,
      align: r.align,
      anticipate: r.anticipate,
      score: r.score ? parseFloat(r.score) : null,
      locked: r.locked,
    });
  } catch (err: any) {
    console.error('POST /ratings error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/ratings/:empId/lock
 * Lock a rating (irreversible). All 4 competencies must be rated.
 */
router.post('/:empId/lock', requireAuth, requireRole('Manager'), async (req: Request, res: Response) => {
  try {
    if (!req.user) { res.status(401).json({ error: 'Not authenticated' }); return; }

    const empId = Array.isArray(req.params.empId) ? req.params.empId[0] : req.params.empId;
    const empResult = await query(
      'SELECT emp_id FROM employees WHERE emp_id = $1 AND manager_emp_id = $2',
      [empId, req.user.empId]
    );
    if (empResult.rows.length === 0) {
      res.status(403).json({ error: 'You can only lock ratings for your direct reports' });
      return;
    }

    // Get current rating
    const ratingResult = await query('SELECT * FROM ratings WHERE emp_id = $1', [empId]);
    if (ratingResult.rows.length === 0) {
      res.status(404).json({ error: 'No rating found for this employee' });
      return;
    }

    const rating = ratingResult.rows[0];
    if (rating.locked) {
      res.status(400).json({ error: 'Rating is already locked' });
      return;
    }

    if (rating.act == null || rating.adapt == null || rating.align == null || rating.anticipate == null) {
      res.status(400).json({ error: 'All 4 competencies must be rated before locking' });
      return;
    }

    // Calculate final score
    const score = calcScore(rating.act, rating.adapt, rating.align, rating.anticipate);

    // Lock it
    await query(
      'UPDATE ratings SET locked = TRUE, locked_at = NOW(), score = $2 WHERE emp_id = $1',
      [empId, score]
    );

    // Audit
    await query(
      `INSERT INTO audit_log (action, by_emp_id, by_name, by_role, target_emp_id, detail)
       VALUES ('Lock Rating', $1, $2, 'Manager', $3, $4)`,
      [req.user.empId, req.user.name, empId, `Score ${score.toFixed(2)}`]
    );

    res.json({ empId, locked: true, score, lockedAt: new Date().toISOString() });
  } catch (err: any) {
    console.error('POST /ratings/:empId/lock error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
