import pg from 'pg';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const { Pool, Client } = pg;
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();
// Also allow root .env.local (populated by `neon deploy`) as fallback
dotenv.config({ path: path.resolve(__dirname, '../../.env.local') });

const databaseUrl = (process.env.DATABASE_URL || '').trim();
const unpooledUrl = (process.env.DATABASE_URL_UNPOOLED || databaseUrl).trim();
const requiresSsl =
  process.env.PGSSL === 'true' ||
  databaseUrl.includes('neon.tech') ||
  databaseUrl.includes('sslmode=require') ||
  databaseUrl.includes('render.com');

function buildConnConfig(connectionString) {
  return connectionString
    ? {
        connectionString,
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
}

export const pool = new Pool({
  ...buildConnConfig(databaseUrl),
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
 * using DATABASE_URL_UNPOOLED when available (Neon best practice for DDL migrations).
 */
export async function initDatabaseSchema() {
  const schemaPath = path.resolve(__dirname, '../schema.sql');
  const sql = await fs.readFile(schemaPath, 'utf-8');

  if (unpooledUrl && unpooledUrl !== databaseUrl) {
    const client = new Client(buildConnConfig(unpooledUrl));
    await client.connect();
    try {
      await client.query(sql);
    } finally {
      await client.end();
    }
  } else {
    await pool.query(sql);
  }
  console.log('[PostgreSQL] Schema verified and ready.');
}

export default pool;
