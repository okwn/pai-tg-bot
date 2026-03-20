/**
 * Migration runner for Pai database
 * Applies SQL migrations from the migrations folder
 */

import { getPool } from '../src/client.js';
import { loadConfig } from '@pai/config';
import fs from 'fs';
import path from 'path';

async function runMigrations() {
  console.log('Starting database migrations...');

  const pool = getPool();

  try {
    // Create migrations tracking table if not exists
    await pool.query(`
      CREATE TABLE IF NOT EXISTS _migrations (
        id SERIAL PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        applied_at TIMESTAMP DEFAULT NOW()
      )
    `);

    // Get list of migration files
    const migrationsDir = path.join(process.cwd(), 'packages', 'db', 'migrations');
    const files = fs.readdirSync(migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .sort();

    console.log(`Found ${files.length} migration files`);

    for (const file of files) {
      // Check if already applied
      const result = await pool.query(
        'SELECT id FROM _migrations WHERE name = $1',
        [file]
      );

      if (result.rows.length > 0) {
        console.log(`  Skipping ${file} (already applied)`);
        continue;
      }

      console.log(`  Applying ${file}...`);

      // Read and execute migration
      const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');

      await pool.query('BEGIN');
      try {
        await pool.query(sql);
        await pool.query(
          'INSERT INTO _migrations (name) VALUES ($1)',
          [file]
        );
        await pool.query('COMMIT');
        console.log(`    ✓ ${file} applied successfully`);
      } catch (error) {
        await pool.query('ROLLBACK');
        console.error(`    ✗ ${file} failed:`, error);
        throw error;
      }
    }

    console.log('\nMigrations completed!');

  } catch (error) {
    console.error('Migration failed:', error);
    throw error;
  } finally {
    await pool.end();
  }
}

runMigrations().catch(console.error);
