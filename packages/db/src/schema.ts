import { pgTable, serial, text, timestamp, integer, boolean, pgEnum, index } from 'drizzle-orm/pg-core';
import { vector } from 'pgvector/drizzle-orm';

// Enums
export const messageRoleEnum = pgEnum('message_role', ['user', 'assistant', 'system']);
export const jobStatusEnum = pgEnum('job_status', ['pending', 'processing', 'completed', 'failed']);
export const providerEnum = pgEnum('provider', ['anthropic', 'openai']);
export const memoryScopeEnum = pgEnum('memory_scope', ['global', 'chat', 'user']);
export const eventTypeEnum = pgEnum('event_type', ['decision', 'deadline', 'meeting', 'announcement', 'action_item', 'question', 'other']);
export const embeddingStatusEnum = pgEnum('embedding_status', ['pending', 'processing', 'completed', 'failed']);

// Groups table
export const groups = pgTable('groups', {
  id: serial('id').primaryKey(),
  telegramChatId: text('telegram_chat_id').notNull().unique(),
  title: text('title'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  settings: text('settings').default('{}'), // JSON settings
});

// Personas table (for future multi-persona support)
export const personas = pgTable('personas', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  instructions: text('instructions').notNull(),
  provider: providerEnum('provider').default('anthropic'),
  model: text('model'),
  active: boolean('active').default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Messages table (conversation history)
export const messages = pgTable('messages', {
  id: serial('id').primaryKey(),
  groupId: integer('group_id').references(() => groups.id).notNull(),
  telegramMessageId: text('telegram_message_id'),
  telegramChatId: text('telegram_chat_id').notNull(),
  telegramUserId: text('telegram_user_id'),
  role: messageRoleEnum('role').notNull(),
  content: text('content').notNull(),
  normalizedContent: text('normalized_content'), // Lowercase, punctuation removed for search
  metadata: text('metadata').default('{}'), // JSON metadata
  createdAt: timestamp('created_at').defaultNow().notNull(),
}, (table) => ({
  groupIdIdx: index('messages_group_id_idx').on(table.groupId),
  telegramChatIdIdx: index('messages_telegram_chat_id_idx').on(table.telegramChatId),
  createdAtIdx: index('messages_created_at_idx').on(table.createdAt),
}));

// Memories table (semantic memory using pgvector)
export const memories = pgTable('memories', {
  id: serial('id').primaryKey(),
  scope: memoryScopeEnum('scope').notNull().default('chat'),
  groupId: integer('group_id').references(() => groups.id), // null for global
  telegramUserId: text('telegram_user_id'), // null for chat/global scope

  content: text('content').notNull(),
  normalizedContent: text('normalized_content'), // For keyword search

  // Embedding fields
  embeddingStatus: embeddingStatusEnum('embedding_status').default('pending'),
  embedding: vector('embedding', 1536), // OpenAI embedding dimension
  embeddingModel: text('embedding_model'),
  embeddingJobId: text('embedding_job_id'),

  // Metadata
  metadata: text('metadata').default('{}'),
  source: text('source').default('manual'), // 'manual', 'event', 'auto_extracted'
  importance: integer('importance').default(1), // 1-5 scale

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  scopeIdx: index('memories_scope_idx').on(table.scope),
  groupIdIdx: index('memories_group_id_idx').on(table.groupId),
  userIdIdx: index('memories_telegram_user_id_idx').on(table.telegramUserId),
  statusIdx: index('memories_embedding_status_idx').on(table.embeddingStatus),
}));

// Events table (extracted from chat)
export const events = pgTable('events', {
  id: serial('id').primaryKey(),
  groupId: integer('group_id').references(() => groups.id).notNull(),
  telegramMessageId: text('telegram_message_id'),

  eventType: eventTypeEnum('event_type').notNull(),
  title: text('title').notNull(),
  description: text('description'),
  normalizedTitle: text('normalized_title'),
  normalizedDescription: text('normalized_description'),

  // Event timing (if applicable)
  eventDate: timestamp('event_date'),
  deadlineDate: timestamp('deadline_date'),

  // Embedding for semantic search
  embeddingStatus: embeddingStatusEnum('embedding_status').default('pending'),
  embedding: vector('embedding', 1536),
  embeddingJobId: text('embedding_job_id'),

  // Who/what triggered this
  createdBy: text('created_by'), // user ID
  confidence: integer('confidence').default(50), // 0-100

  // Metadata
  metadata: text('metadata').default('{}'),
  resolved: boolean('resolved').default(false),
  resolvedAt: timestamp('resolved_at'),
  resolvedBy: text('resolved_by'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
}, (table) => ({
  groupIdIdx: index('events_group_id_idx').on(table.groupId),
  eventTypeIdx: index('events_event_type_idx').on(table.eventType),
  eventDateIdx: index('events_event_date_idx').on(table.eventDate),
  createdAtIdx: index('events_created_at_idx').on(table.createdAt),
}));

// Embeddings queue for tracking pending embeddings
export const embeddings = pgTable('embeddings', {
  id: serial('id').primaryKey(),
  jobId: text('job_id').unique(), // BullMQ job ID

  // What we're embedding
  sourceType: text('source_type').notNull(), // 'memory', 'event', 'message'
  sourceId: text('source_id').notNull(), // The record ID

  // Embedding details
  content: text('content').notNull(),
  contentHash: text('content_hash'), // To detect duplicates
  embedding: vector('embedding', 1536),
  embeddingModel: text('embedding_model'),

  status: embeddingStatusEnum('status').default('pending'),
  attempts: integer('attempts').default(0),
  error: text('error'),

  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
}, (table) => ({
  sourceIdx: index('embeddings_source_idx').on(table.sourceType, table.sourceId),
  statusIdx: index('embeddings_status_idx').on(table.status),
}));

// Jobs table (for tracking async job status)
export const jobs = pgTable('jobs', {
  id: serial('id').primaryKey(),
  bullJobId: text('bull_job_id').unique(),
  type: text('type').notNull(), // e.g., 'llm_response', 'embedding', 'event_extraction'
  status: jobStatusEnum('status').default('pending'),
  payload: text('payload').notNull(), // JSON
  result: text('result'), // JSON result
  error: text('error'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  completedAt: timestamp('completed_at'),
});

// Type exports
export type Group = typeof groups.$inferSelect;
export type NewGroup = typeof groups.$inferInsert;
export type Persona = typeof personas.$inferSelect;
export type NewPersona = typeof personas.$inferInsert;
export type Message = typeof messages.$inferSelect;
export type NewMessage = typeof messages.$inferInsert;
export type Memory = typeof memories.$inferSelect;
export type NewMemory = typeof memories.$inferInsert;
export type Event = typeof events.$inferSelect;
export type NewEvent = typeof events.$inferInsert;
export type Embedding = typeof embeddings.$inferSelect;
export type NewEmbedding = typeof embeddings.$inferInsert;
export type Job = typeof jobs.$inferSelect;
export type NewJob = typeof jobs.$inferInsert;

// Enum exports
export type MemoryScope = 'global' | 'chat' | 'user';
export type EventType = 'decision' | 'deadline' | 'meeting' | 'announcement' | 'action_item' | 'question' | 'other';
export type EmbeddingStatus = 'pending' | 'processing' | 'completed' | 'failed';
