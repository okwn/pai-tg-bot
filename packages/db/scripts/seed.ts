/**
 * Seed script for Pai database
 * Run with: pnpm --filter @pai/db db:seed
 */

import { getPool } from '../src/client.js';
import { loadConfig } from '@pai/config';

const seedMemories = [
  {
    scope: 'global' as const,
    content: 'Pai is a helpful AI assistant for group chats, built with TypeScript and designed to be warm and approachable.',
    source: 'seed',
    importance: 5,
  },
  {
    scope: 'global' as const,
    content: 'Pai supports multiple LLM providers including Anthropic Claude and OpenAI GPT models.',
    source: 'seed',
    importance: 3,
  },
  {
    scope: 'global' as const,
    content: 'Pai can remember facts, extract events from conversations, and search through chat history semantically.',
    source: 'seed',
    importance: 4,
  },
];

const seedEvents = [
  {
    event_type: 'decision' as const,
    title: 'Use pgvector for semantic memory',
    description: 'We decided to use pgvector for storing embeddings since we are already using PostgreSQL.',
    confidence: 95,
  },
  {
    event_type: 'meeting' as const,
    title: 'Weekly team sync',
    description: 'Every Monday at 10am UTC',
    confidence: 90,
  },
  {
    event_type: 'deadline' as const,
    title: 'Deploy Pai to production',
    description: 'Target deployment date for the initial release',
    confidence: 80,
  },
];

async function seed() {
  console.log('Starting database seed...');

  const config = loadConfig();
  const pool = getPool();

  try {
    // Check if we already have memories
    const existingMemories = await pool.query('SELECT COUNT(*) FROM memories WHERE source = $1', ['seed']);
    if (parseInt(existingMemories.rows[0].count) > 0) {
      console.log('Seed data already exists, skipping...');
      return;
    }

    // Insert global memories
    console.log('Inserting global memories...');
    for (const memory of seedMemories) {
      await pool.query(
        `INSERT INTO memories (scope, content, source, importance, embedding_status)
         VALUES ($1, $2, $3, $4, 'pending')`,
        [memory.scope, memory.content, memory.source, memory.importance]
      );
      console.log(`  - Added memory: ${memory.content.substring(0, 50)}...`);
    }

    console.log('\nSeed completed successfully!');
    console.log('\nNote: Embeddings will be generated asynchronously for new memories.');

  } catch (error) {
    console.error('Seed failed:', error);
    throw error;
  } finally {
    await pool.end();
  }
}

seed().catch(console.error);
