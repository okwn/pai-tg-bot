-- Migration: 0001_initial_schema
-- Description: Initial schema for Pai bot

-- Create pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Enums
CREATE TYPE message_role AS ENUM ('user', 'assistant', 'system');
CREATE TYPE job_status AS ENUM ('pending', 'processing', 'completed', 'failed');
CREATE TYPE provider AS ENUM ('anthropic', 'openai');
CREATE TYPE memory_scope AS ENUM ('global', 'chat', 'user');
CREATE TYPE event_type AS ENUM ('decision', 'deadline', 'meeting', 'announcement', 'action_item', 'question', 'other');
CREATE TYPE embedding_status AS ENUM ('pending', 'processing', 'completed', 'failed');

-- Groups table
CREATE TABLE groups (
  id SERIAL PRIMARY KEY,
  telegram_chat_id TEXT NOT NULL UNIQUE,
  title TEXT,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP DEFAULT NOW() NOT NULL,
  settings TEXT DEFAULT '{}'
);

-- Personas table
CREATE TABLE personas (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  instructions TEXT NOT NULL,
  provider provider DEFAULT 'anthropic',
  model TEXT,
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

-- Messages table
CREATE TABLE messages (
  id SERIAL PRIMARY KEY,
  group_id INTEGER REFERENCES groups(id) NOT NULL,
  telegram_message_id TEXT,
  telegram_chat_id TEXT NOT NULL,
  telegram_user_id TEXT,
  role message_role NOT NULL,
  content TEXT NOT NULL,
  normalized_content TEXT,
  metadata TEXT DEFAULT '{}',
  created_at TIMESTAMP DEFAULT NOW() NOT NULL
);

CREATE INDEX messages_group_id_idx ON messages(group_id);
CREATE INDEX messages_telegram_chat_id_idx ON messages(telegram_chat_id);
CREATE INDEX messages_created_at_idx ON messages(created_at);

-- Memories table
CREATE TABLE memories (
  id SERIAL PRIMARY KEY,
  scope memory_scope NOT NULL DEFAULT 'chat',
  group_id INTEGER REFERENCES groups(id),
  telegram_user_id TEXT,

  content TEXT NOT NULL,
  normalized_content TEXT,

  embedding_status embedding_status DEFAULT 'pending',
  embedding vector(1536),
  embedding_model TEXT,
  embedding_job_id TEXT,

  metadata TEXT DEFAULT '{}',
  source TEXT DEFAULT 'manual',
  importance INTEGER DEFAULT 1,

  created_at TIMESTAMP DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP DEFAULT NOW() NOT NULL
);

CREATE INDEX memories_scope_idx ON memories(scope);
CREATE INDEX memories_group_id_idx ON memories(group_id);
CREATE INDEX memories_telegram_user_id_idx ON memories(telegram_user_id);
CREATE INDEX memories_embedding_status_idx ON memories(embedding_status);

-- Events table
CREATE TABLE events (
  id SERIAL PRIMARY KEY,
  group_id INTEGER REFERENCES groups(id) NOT NULL,
  telegram_message_id TEXT,

  event_type event_type NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  normalized_title TEXT,
  normalized_description TEXT,

  event_date TIMESTAMP,
  deadline_date TIMESTAMP,

  embedding_status embedding_status DEFAULT 'pending',
  embedding vector(1536),
  embedding_job_id TEXT,

  created_by TEXT,
  confidence INTEGER DEFAULT 50,

  metadata TEXT DEFAULT '{}',
  resolved BOOLEAN DEFAULT false,
  resolved_at TIMESTAMP,
  resolved_by TEXT,

  created_at TIMESTAMP DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMP DEFAULT NOW() NOT NULL
);

CREATE INDEX events_group_id_idx ON events(group_id);
CREATE INDEX events_event_type_idx ON events(event_type);
CREATE INDEX events_event_date_idx ON events(event_date);
CREATE INDEX events_created_at_idx ON events(created_at);

-- Embeddings table
CREATE TABLE embeddings (
  id SERIAL PRIMARY KEY,
  job_id TEXT UNIQUE,

  source_type TEXT NOT NULL,
  source_id TEXT NOT NULL,

  content TEXT NOT NULL,
  content_hash TEXT,
  embedding vector(1536),
  embedding_model TEXT,

  status embedding_status DEFAULT 'pending',
  attempts INTEGER DEFAULT 0,
  error TEXT,

  created_at TIMESTAMP DEFAULT NOW() NOT NULL,
  completed_at TIMESTAMP
);

CREATE INDEX embeddings_source_idx ON embeddings(source_type, source_id);
CREATE INDEX embeddings_status_idx ON embeddings(status);

-- Jobs table
CREATE TABLE jobs (
  id SERIAL PRIMARY KEY,
  bull_job_id TEXT UNIQUE,
  type TEXT NOT NULL,
  status job_status DEFAULT 'pending',
  payload TEXT NOT NULL,
  result TEXT,
  error TEXT,
  created_at TIMESTAMP DEFAULT NOW() NOT NULL,
  completed_at TIMESTAMP
);
