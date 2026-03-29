import { Router, Request, Response } from 'express';
import { requireAuth, getScopedEmpIds } from '../middleware/auth.js';
import { buildWorkflowRecords } from '../lib/workflow.js';
import * as XLSX from 'xlsx';

const router = Router();

function escapeCsv(value: unknown): string {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function formatDecisionLabel(value: unknown): string {
  return String(value ?? '')
    .replace(/Not HiPo/g, 'Not Top Potential')
    .replace(/HiPo/g, 'Top Potential');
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
        'ACT',
        'ADAPT',
        'ALIGN',
        'ANTICIPATE',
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
        record.act ?? '',
        record.adapt ?? '',
        record.align ?? '',
        record.anticipate ?? '',
        record.score ?? '',
        formatDecisionLabel(record.systemDecision),
        formatDecisionLabel(record.managerDecision),
        record.managerJustification,
        formatDecisionLabel(record.skipDecision),
        record.skipJustification,
        formatDecisionLabel(record.buHeadDecision),
        record.buHeadJustification,
        formatDecisionLabel(record.finalStatus),
        record.nextStage,
      ]),
    ];

    const csv = rows.map(row => row.map(escapeCsv).join(',')).join('\n');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="top_potential_workflow_export.csv"');
    res.send(csv);
  } catch (err: any) {
    console.error('GET /workflow/export.csv error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/export.xlsx', requireAuth, async (req: Request, res: Response) => {
  try {
    if (!req.user) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    const scopedIds = await getScopedEmpIds(req.user);
    const records = await buildWorkflowRecords(scopedIds);
    const data = records.map((r) => ({
      'Emp ID': r.empId,
      'Name': r.name,
      'Designation': r.designation,
      'Manager': r.managerName,
      'Business Unit': r.businessUnit,
      'Sector': r.sector,
      'Tenure': r.tenure,
      'Tenure Group': r.tenureGroup,
      'ACT': r.act ?? '',
      'ADAPT': r.adapt ?? '',
      'ALIGN': r.align ?? '',
      'ANTICIPATE': r.anticipate ?? '',
      'Score': r.score ?? '',
      'System Decision': formatDecisionLabel(r.systemDecision),
      'Manager Decision': formatDecisionLabel(r.managerDecision),
      'Manager Justification': r.managerJustification,
      'Skip Decision': formatDecisionLabel(r.skipDecision),
      'Skip Justification': r.skipJustification,
      'BU Head Decision': formatDecisionLabel(r.buHeadDecision),
      'BU Head Justification': r.buHeadJustification,
      'Final Status': formatDecisionLabel(r.finalStatus),
      'Next Stage': r.nextStage,
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Top Potential Workflow');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="top_potential_workflow_export.xlsx"');
    res.send(Buffer.from(buf));
  } catch (err: any) {
    console.error('GET /workflow/export.xlsx error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
