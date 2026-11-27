import pg from 'pg';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const { Pool } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const databaseUrl = (process.env.DATABASE_URL || '').trim();
const requiresSsl =
  process.env.PGSSL === 'true' ||
  databaseUrl.includes('neon.tech') ||
  databaseUrl.includes('sslmode=require') ||
  databaseUrl.includes('render.com');

const poolConfig = databaseUrl
  ? {
      connectionString: databaseUrl,
      ssl: requiresSsl ? { rejectUnauthorized: false } : false,
    }
  : {
      host: process.env.PGHOST || 'localhost',
      port: Number(process.env.PGPORT || 5432),
      user: process.env.PGUSER || 'postgres',
      password: process.env.PGPASSWORD || 'postgres',
      database: process.env.PGDATABASE || 'viddoc_roadmap',
      ssl: process.env.PGSSL === 'true' ? { rejectUnauthorized: false } : false,
    };

export const pool = new Pool({
  ...poolConfig,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
});

pool.on('error', (err) => {
  console.error('[PostgreSQL] Unexpected idle client error:', err.message);
});

export async function query(text, params) {
  return pool.query(text, params);
}

export async function testConnection() {
  const client = await pool.connect();
  try {
    await client.query('SELECT 1');
    console.log(`[PostgreSQL] Connected successfully (${requiresSsl ? 'SSL' : 'local'}).`);
  } finally {
    client.release();
  }
}

/**
 * Automatically run schema.sql on startup (idempotent CREATE TABLE IF NOT EXISTS)
 * so fresh cloud databases like Neon work immediately with zero manual SQL steps.
 */
export async function initDatabaseSchema() {
  const schemaPath = path.resolve(__dirname, '../schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf-8');
  await pool.query(sql);
  console.log('[PostgreSQL] Schema verified and ready.');
}

export default pool;
