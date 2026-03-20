-- Migration: 0002_seed_data
-- Description: Seed data for Pai bot - example memories and events

-- Insert a global memory
INSERT INTO memories (scope, content, source, importance, embedding_status)
VALUES (
  'global',
  'Pai is a helpful AI assistant for group chats, built with TypeScript and designed to be warm and approachable.',
  'seed',
  5,
  'completed'
);

-- Insert a group memory (example - needs a group to exist first)
-- This will be populated when groups interact with the bot

-- Example event types reference
-- Events are created dynamically from chat messages using the event extraction pipeline
