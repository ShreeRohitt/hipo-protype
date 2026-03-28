import { Router, Request, Response } from 'express';
import { requireAuth, getScopedEmpIds } from '../middleware/auth.js';
import { buildWorkflowRecords } from '../lib/workflow.js';

const router = Router();

function escapeCsv(value: unknown): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

router.get('/records', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const scopedIds = await getScopedEmpIds(req.user);
    const records = await buildWorkflowRecords(scopedIds);
    res.json(records);
  } catch (err: any) {
    console.error('GET /workflow/records error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/export.csv', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const scopedIds = await getScopedEmpIds(req.user);
    const records = await buildWorkflowRecords(scopedIds);
    const rows = [
      [
        'Emp ID',
        'Name',
        'Designation',
        'Manager',
        'Business Unit',
        'Sector',
        'Tenure',
        'Tenure Group',
        'Score',
        'System Decision',
        'Manager Decision',
        'Manager Justification',
        'Skip Decision',
        'Skip Justification',
        'BU Head Decision',
        'BU Head Justification',
        'Final Status',
        'Next Stage',
      ],
      ...records.map((record) => [
        record.empId,
        record.name,
        record.designation,
        record.managerName,
        record.businessUnit,
        record.sector,
        record.tenure,
        record.tenureGroup,
        record.score ?? '',
        record.systemDecision,
        record.managerDecision,
        record.managerJustification,
        record.skipDecision,
        record.skipJustification,
        record.buHeadDecision,
        record.buHeadJustification,
        record.finalStatus,
        record.nextStage,
      ]),
    ];

    const csv = rows.map(row => row.map(escapeCsv).join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="hipo_workflow_export.csv"');
    res.send(csv);
  } catch (err: any) {
    console.error('GET /workflow/export.csv error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
