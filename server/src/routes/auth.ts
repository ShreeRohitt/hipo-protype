// ═══════════════════════════════════════════════════════════
// HiPo Server — Auth Routes (OTP + JWT)
// ═══════════════════════════════════════════════════════════

import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../db/connection.js';

const router = Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret';
const JWT_EXPIRY = process.env.JWT_EXPIRY || '8h';
const OTP_EXPIRY_MIN = parseInt(process.env.OTP_EXPIRY_MINUTES || '5', 10);

/**
 * POST /api/auth/send-otp
 * Body: { email: string }
 * Generates a 6-digit OTP, stores bcrypt hash, and in dev mode logs it.
 */
router.post('/send-otp', async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    if (!email) {
      res.status(400).json({ error: 'Email is required' });
      return;
    }

    const normalEmail = email.trim().toLowerCase();

    // Check user exists in access_users
    const userResult = await query(
      'SELECT * FROM access_users WHERE LOWER(email) = $1 AND active = TRUE',
      [normalEmail]
    );

    if (userResult.rows.length === 0) {
      res.status(404).json({ error: 'No active user found with this email' });
      return;
    }

    // Generate 6-digit OTP
    const otp = String(Math.floor(100000 + Math.random() * 900000));

    // Hash OTP
    const otpHash = await bcrypt.hash(otp, 10);

    // Set expiry
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MIN * 60 * 1000);

    // Invalidate old OTPs for this email
    await query(
      'UPDATE otp_sessions SET used = TRUE WHERE email = $1 AND used = FALSE',
      [normalEmail]
    );

    // Store new OTP session
    await query(
      'INSERT INTO otp_sessions (email, otp_hash, expires_at) VALUES ($1, $2, $3)',
      [normalEmail, otpHash, expiresAt]
    );

    // In dev mode, log OTP to console (no email sending)
    if (!process.env.SMTP_HOST) {
      console.log(`\n🔑 OTP for ${normalEmail}: ${otp}\n`);
    } else {
      // TODO: Send via Nodemailer
      console.log(`📧 Would send OTP to ${normalEmail} via SMTP`);
    }

    res.json({ message: 'OTP sent', expiresIn: OTP_EXPIRY_MIN * 60 });
  } catch (err: any) {
    console.error('send-otp error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/auth/verify-otp
 * Body: { email: string, otp: string }
 * Verifies OTP and returns JWT.
 */
router.post('/verify-otp', async (req: Request, res: Response) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp) {
      res.status(400).json({ error: 'Email and OTP are required' });
      return;
    }

    const normalEmail = email.trim().toLowerCase();

    // Find valid OTP session
    const otpResult = await query(
      `SELECT * FROM otp_sessions 
       WHERE email = $1 AND used = FALSE AND expires_at > NOW()
       ORDER BY created_at DESC LIMIT 1`,
      [normalEmail]
    );

    if (otpResult.rows.length === 0) {
      res.status(401).json({ error: 'No valid OTP found. Request a new one.' });
      return;
    }

    const session = otpResult.rows[0];

    // Verify OTP hash
    const valid = await bcrypt.compare(otp, session.otp_hash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid OTP' });
      return;
    }

    // Mark OTP as used
    await query('UPDATE otp_sessions SET used = TRUE WHERE id = $1', [session.id]);

    // Get user
    const userResult = await query(
      'SELECT * FROM access_users WHERE LOWER(email) = $1 AND active = TRUE',
      [normalEmail]
    );

    if (userResult.rows.length === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const user = userResult.rows[0];

    // Helper to parse PostgreSQL array literals
    const parsePgArray = (val: any) => {
      if (Array.isArray(val)) return val;
      if (typeof val === 'string') {
        return val.replace(/^{|}$/g, '').replace(/"/g, '').split(/[,|]/).map(s => s.trim()).filter(Boolean);
      }
      return [];
    };

    // Create JWT payload
    const payload = {
      empId: user.emp_id,
      email: user.email,
      name: user.name,
      roles: parsePgArray(user.roles),
      businessUnit: user.business_unit || '',
      sector: user.sector || '',
      managesManagerIds: parsePgArray(user.manages_manager_ids),
    };

    const token = jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRY } as jwt.SignOptions);

    // Log audit
    await query(
      `INSERT INTO audit_log (action, by_emp_id, by_name, by_role, detail)
       VALUES ('Login', $1, $2, $3, 'Logged in via OTP')`,
      [user.emp_id, user.name, user.roles[0] || '']
    );

    res.json({
      token,
      user: payload,
    });
  } catch (err: any) {
    console.error('verify-otp error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * POST /api/auth/logout
 * Logs the logout action.
 */
router.post('/logout', async (req: Request, res: Response) => {
  try {
    // Optionally log audit if user header exists
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
      try {
        const decoded = jwt.verify(authHeader.slice(7), JWT_SECRET) as any;
        await query(
          `INSERT INTO audit_log (action, by_emp_id, by_name, detail)
           VALUES ('Logout', $1, $2, 'User logged out')`,
          [decoded.empId, decoded.name]
        );
      } catch { /* token may be expired, that's fine */ }
    }

    res.json({ message: 'Logged out' });
  } catch (err: any) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
