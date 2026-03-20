import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './index.js';
import { loadConfig } from '@pai/config';

const { Pool } = pg;

let pool: pg.Pool | null = null;
let db: ReturnType<typeof drizzle> | null = null;

/**
 * Get or create the database pool
 */
export function getPool(): pg.Pool {
  if (pool) return pool;

  const config = loadConfig();

  pool = new Pool({
    host: config.postgres.host,
    port: config.postgres.port,
    user: config.postgres.user,
    password: config.postgres.password,
    database: config.postgres.db,
    max: 20,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 2000,
  });

  pool.on('error', err => {
    console.error('Unexpected error on idle client', err);
  });

  return pool;
}

/**
 * Get the Drizzle instance
 */
export function getDb() {
  if (db) return db;

  const pool = getPool();
  db = drizzle(pool, { schema });
  return db;
}

/**
 * Close the database pool
 */
export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
    db = null;
  }
}
