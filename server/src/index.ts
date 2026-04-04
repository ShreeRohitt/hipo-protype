// ═══════════════════════════════════════════════════════════
// HiPo Server — Express Entry Point
// ═══════════════════════════════════════════════════════════

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import { testConnection } from './db/connection.js';

// Routes
import authRoutes from './routes/auth.js';
import employeeRoutes from './routes/employees.js';
import ratingRoutes from './routes/ratings.js';
import overrideRoutes from './routes/overrides.js';
import auditRoutes from './routes/audit.js';
import adminRoutes from './routes/admin.js';
import workflowRoutes from './routes/workflow.js';
import reviewRankingRoutes from './routes/review-rankings.js';
import reviewScoreRoutes from './routes/review-scores.js';

dotenv.config();

const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173';

// ── Middleware ──

app.use(helmet());
app.use(cors({
  origin: CLIENT_URL,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));

// ── Routes ──

app.use('/api/auth', authRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/ratings', ratingRoutes);
app.use('/api/overrides', overrideRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/workflow', workflowRoutes);
app.use('/api/review-rankings', reviewRankingRoutes);
app.use('/api/review-scores', reviewScoreRoutes);

// ── Health check ──

app.get('/api/health', async (_req, res) => {
  const dbOk = await testConnection();
  res.json({
    status: dbOk ? 'ok' : 'degraded',
    database: dbOk ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  });
});

// ── 404 handler ──

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// ── Error handler ──

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('🔴 Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Start server ──

async function start() {
  console.log('');
  console.log('═══════════════════════════════════════════');
  console.log('  HiPo Identification System — Server');
  console.log('═══════════════════════════════════════════');

  const dbOk = await testConnection();
  if (dbOk) {
    console.log('✅ Database connected');
  } else {
    console.warn('⚠ Database not available — server starting anyway');
    console.warn('  Run: docker-compose up -d  (or start PostgreSQL)');
  }

  app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`🌐 CORS allowing: ${CLIENT_URL}`);
    console.log(`📡 Health check: http://localhost:${PORT}/api/health`);
    console.log('');
  });
}

start();
