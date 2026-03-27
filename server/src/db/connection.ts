// ═══════════════════════════════════════════════════════════
// HiPo Server — PostgreSQL Connection Pool
// ═══════════════════════════════════════════════════════════

import pg from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

pool.on('error', (err) => {
  console.error('🔴 Unexpected PG pool error:', err.message);
});

pool.on('connect', () => {
  console.log('🟢 New PG connection established');
});

/** Run a query with parameterised values */
export async function query<T extends pg.QueryResultRow = any>(
  text: string,
  params?: unknown[]
): Promise<pg.QueryResult<T>> {
  const start = Date.now();
  const result = await pool.query<T>(text, params);
  const duration = Date.now() - start;
  if (duration > 500) {
    console.warn(`⚠ Slow query (${duration}ms):`, text.substring(0, 80));
  }
  return result;
}

/** Get a client for transactions */
export async function getClient() {
  const client = await pool.connect();
  return client;
}

/** Test connection */
export async function testConnection(): Promise<boolean> {
  try {
    await pool.query('SELECT NOW()');
    return true;
  } catch (err: any) {
    console.error('🔴 DB connection failed:', err.message);
    return false;
  }
}

export default pool;
