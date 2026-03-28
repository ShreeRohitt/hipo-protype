// ═══════════════════════════════════════════════════════════
// HiPo Server — Admin Routes (Excel Upload + User Management)
// ═══════════════════════════════════════════════════════════

import { Router, Request, Response } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { query, getClient } from '../db/connection.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } });

// ── Helper: normalise ID strings ──
function nid(v: unknown): string {
  return String(v == null ? '' : v).trim().replace(/\.0+$/, '').replace(/\s+/g, '');
}

function nk(s: string): string {
  return String(s || '').toLowerCase().replace(/[\s_\-\.]+/g, '');
}

function fv(row: Record<string, unknown>, ...keys: string[]): string {
  for (const k of keys) {
    const norm = nk(k);
    const found = Object.keys(row).find(rk => nk(rk) === norm);
    if (found !== undefined) {
      const val = row[found];
      if (val === null || val === undefined) continue;
      const s = String(val).trim().replace(/\.0+$/, '');
      if (s !== '') return s;
    }
  }
  return '';
}

/**
 * POST /api/admin/upload-employees
 * Upload employee Excel file. Parses and inserts into employees table.
 * Replaces all existing employees (truncate + insert).
 */
router.post('/upload-employees', requireAuth, requireRole('BUHR', 'BU_Head'), upload.single('file'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
    const logs: string[] = [];
    logs.push(`Sheets: [${wb.SheetNames.join(', ')}]`);

    for (const sn of wb.SheetNames) {
      const ws = wb.Sheets[sn];
      const rows: Record<string, unknown>[] = XLSX.utils.sheet_to_json(ws, { defval: null, raw: false });
      if (!rows.length) continue;

      const sample = rows[0];
      const hasId = Object.keys(sample).some(k => nk(k).includes('empid') || nk(k) === 'empid');
      if (!hasId) { logs.push(`Sheet "${sn}" skipped — no emp_id column`); continue; }

      logs.push(`Sheet "${sn}": ${rows.length} rows, cols: ${Object.keys(sample).join(', ')}`);

      const employees = rows.map(r => ({
        empId: nid(fv(r as Record<string, unknown>, 'Emp ID', 'EmpID', 'emp_id', 'Emp_ID', 'Employee ID')),
        name: fv(r as Record<string, unknown>, 'Full Name', 'FullName', 'Name', 'full_name'),
        designation: fv(r as Record<string, unknown>, 'Designation'),
        sector: fv(r as Record<string, unknown>, 'Sector'),
        businessUnit: fv(r as Record<string, unknown>, 'Business Unit', 'BusinessUnit', 'Business_Unit', 'BU'),
        function: fv(r as Record<string, unknown>, 'Function'),
        managerName: fv(r as Record<string, unknown>, 'Manager Name', 'ManagerName', 'Manager_Name'),
        managerEmpId: nid(fv(r as Record<string, unknown>, 'Manager Emp ID', 'ManagerEmpID', 'Manager_Emp_ID')),
        email: fv(r as Record<string, unknown>, 'Email', 'email', 'Email ID').toLowerCase(),
        rawTenure: fv(r as Record<string, unknown>, 'Tenure'),
        doj: fv(r as Record<string, unknown>, 'DOJ', 'Date of Joining', 'DateOfJoining', 'date_of_joining'),
        positionLevel: fv(r as Record<string, unknown>, 'Position Level', 'PositionLevel', 'Position_Level'),
        location: fv(r as Record<string, unknown>, 'Location'),
        level: fv(r as Record<string, unknown>, 'Level'),
      })).filter(e => e.empId !== '');

      // C1: Compute tenure — explicit value → DOJ computation → default to 3+ years
      for (const e of employees) {
        const parsed = parseFloat(e.rawTenure);
        if (!isNaN(parsed) && parsed > 0) {
          (e as any).tenure = parsed;
        } else if (e.doj) {
          const dojDate = new Date(e.doj);
          if (!isNaN(dojDate.getTime())) {
            (e as any).tenure = +(((Date.now() - dojDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000)).toFixed(2));
          } else {
            (e as any).tenure = 4;
            logs.push(`⚠ ${e.name} (${e.empId}): invalid DOJ, defaulting to 3+ years band`);
          }
        } else {
          (e as any).tenure = 4;
          logs.push(`⚠ ${e.name} (${e.empId}): no Tenure or DOJ, defaulting to 3+ years band`);
        }
      }

      if (employees.length === 0) { logs.push(`No valid employees found in sheet "${sn}"`); continue; }

      // Transaction: truncate + bulk insert
      const client = await getClient();
      try {
        await client.query('BEGIN');

        // Upsert employees without deleting existing rows.
        // This prevents ON DELETE CASCADE from wiping saved `ratings` and `overrides`
        // when a user re-uploads Excel during different logins.

        // Insert all employees
        for (const e of employees) {
          const tenureGroup = (e as any).tenure <= 3 ? '0-3 years' : '3+ years';
          await client.query(
            `INSERT INTO employees (emp_id, full_name, designation, sector, business_unit, function,
             manager_name, manager_emp_id, email, tenure, tenure_group, location, level, doj, position_level)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
             ON CONFLICT (emp_id) DO UPDATE SET
               full_name = $2, designation = $3, sector = $4, business_unit = $5, function = $6,
               manager_name = $7, manager_emp_id = $8, email = $9, tenure = $10, tenure_group = $11,
               location = $12, level = $13, doj = $14, position_level = $15`,
            [e.empId, e.name, e.designation, e.sector, e.businessUnit, e.function,
             e.managerName, e.managerEmpId, e.email, (e as any).tenure, tenureGroup, e.location, e.level,
             e.doj || null, e.positionLevel || null]
          );
        }

        // C6: Validate manager_emp_ids against access_users
        const uniqueMgrIds = [...new Set(employees.map(e => e.managerEmpId).filter(Boolean))];
        if (uniqueMgrIds.length > 0) {
          const mgrCheck = await client.query(
            `SELECT emp_id FROM access_users WHERE emp_id = ANY($1)`,
            [uniqueMgrIds]
          );
          const validMgrIds = new Set(mgrCheck.rows.map((r: any) => r.emp_id));
          for (const mgrId of uniqueMgrIds) {
            if (!validMgrIds.has(mgrId)) {
              logs.push(`⚠ Manager Emp ID "${mgrId}" not found in Access Config`);
            }
          }
        }

        await client.query('COMMIT');
        logs.push(`✅ Inserted ${employees.length} employees`);

        res.json({ success: true, count: employees.length, logs });
        return;
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    }

    res.status(400).json({ success: false, error: 'No valid employee data found', logs });
  } catch (err: any) {
    console.error('upload-employees error:', err.message);
    res.status(500).json({ error: 'Failed to process file: ' + err.message });
  }
});

/**
 * POST /api/admin/upload-access
 * Upload access config Excel file. Parses and inserts into access_users table.
 */
router.post('/upload-access', requireAuth, requireRole('BUHR', 'BU_Head'), upload.single('file'), async (req: Request, res: Response) => {
  try {
    if (!req.file) {
      res.status(400).json({ error: 'No file uploaded' });
      return;
    }

    const wb = XLSX.read(req.file.buffer, { type: 'buffer' });
    const logs: string[] = [];

    for (const sn of wb.SheetNames) {
      if (/instruct|change|log/i.test(sn)) continue;
      const ws = wb.Sheets[sn];

      for (const skip of [0, 1, 2, 3, 4]) {
        const rows: Record<string, unknown>[] = XLSX.utils.sheet_to_json(ws, { defval: null, raw: false, range: skip });
        if (!rows.length) continue;

        const sample = rows[0];
        const hasRole = Object.keys(sample).some(k => nk(k) === 'role' || nk(k) === 'roles');
        const hasId = Object.keys(sample).some(k => nk(k).includes('id'));
        if (!hasRole || !hasId) continue;

        logs.push(`Sheet "${sn}" range:${skip}: ${rows.length} rows`);

        const users = rows.map(r => ({
          empId: nid(fv(r as Record<string, unknown>, 'Emp_ID', 'EmpID', 'Emp ID', 'Employee ID', 'emp_id')),
          name: fv(r as Record<string, unknown>, 'Name', 'Full Name', 'FullName'),
          email: fv(r as Record<string, unknown>, 'Email', 'email', 'Email ID', 'work_email').toLowerCase(),
          roles: fv(r as Record<string, unknown>, 'Roles', 'Role', 'role', 'roles'),
          businessUnit: fv(r as Record<string, unknown>, 'Business_Unit', 'Business Unit', 'BU'),
          sector: fv(r as Record<string, unknown>, 'Sector'),
          mgrIds: fv(r as Record<string, unknown>, 'Manages_Manager_IDs', 'Manages Manager IDs', 'Scope', 'manages_manager_ids'),
          active: fv(r as Record<string, unknown>, 'Active', 'Active (Yes/No)', 'active'),
        })).filter(u => {
          const r = String(u.roles || '').trim();
          return u.empId && r && /Manager|BUHR|BU.Head|Skip/i.test(r);
        });

        if (!users.length) continue;

        // Transaction: delete + insert
        const client = await getClient();
        try {
          await client.query('BEGIN');
          await client.query('DELETE FROM access_users');

          for (const u of users) {
            // Parse roles: "Manager|Skip_Manager" → ['Manager', 'Skip_Manager']
            const roleArr = u.roles.split('|').map(r => r.trim()).filter(Boolean);
            // Parse manager IDs: "MGR001,MGR002" → ['MGR001', 'MGR002']
            const mgrIdArr = u.mgrIds.split(',').map(s => nid(s)).filter(Boolean);
            const isActive = !/no/i.test(u.active);

            await client.query(
              `INSERT INTO access_users (emp_id, name, email, roles, business_unit, sector, manages_manager_ids, active)
               VALUES ($1, $2, $3, $4::role_name[], $5, $6, $7, $8)
               ON CONFLICT (emp_id) DO UPDATE SET
                 name = $2, email = $3, roles = $4::role_name[], business_unit = $5, sector = $6,
                 manages_manager_ids = $7, active = $8`,
              [u.empId, u.name, u.email, roleArr, u.businessUnit, u.sector, mgrIdArr, isActive]
            );
          }

          await client.query('COMMIT');
          logs.push(`✅ Inserted ${users.length} access users`);

          res.json({ success: true, count: users.length, logs });
          return;
        } catch (err) {
          await client.query('ROLLBACK');
          throw err;
        } finally {
          client.release();
        }
      }
    }

    res.status(400).json({ success: false, error: 'No valid access user data found', logs });
  } catch (err: any) {
    console.error('upload-access error:', err.message);
    res.status(500).json({ error: 'Failed to process file: ' + err.message });
  }
});

/**
 * GET /api/admin/users
 * List all access users.
 */
router.get('/users', requireAuth, requireRole('BUHR', 'BU_Head'), async (_req: Request, res: Response) => {
  try {
    const result = await query('SELECT * FROM access_users ORDER BY name');
    const users = result.rows.map(r => ({
      empId: r.emp_id,
      name: r.name,
      email: r.email,
      roles: r.roles,
      businessUnit: r.business_unit,
      sector: r.sector,
      managesManagerIds: r.manages_manager_ids,
      active: r.active,
    }));
    res.json(users);
  } catch (err: any) {
    console.error('GET /admin/users error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
