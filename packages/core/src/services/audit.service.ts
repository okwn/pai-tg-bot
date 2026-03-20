/**
 * Audit Service
 * Tracks all admin changes for compliance and debugging
 */

export type AuditAction =
  | 'settings_change'
  | 'provider_change'
  | 'model_change'
  | 'latency_mode_change'
  | 'persona_change'
  | 'tone_change'
  | 'auto_reply_toggle'
  | 'api_key_set'
  | 'api_key_delete'
  | 'admin_add'
  | 'admin_remove'
  | 'rate_limit_change'
  | 'memory_add'
  | 'memory_delete'
  | 'event_resolve'
  | 'self_test_run'
  | 'diagnostics_run';

export interface AuditEntry {
  id: string;
  timestamp: Date;
  action: AuditAction;
  actorId: string;
  actorUsername?: string;
  chatId?: string;
  details: Record<string, unknown>;
  success: boolean;
  error?: string;
}

// In-memory audit log (would be DB-backed in production)
const auditLog: AuditEntry[] = [];
const MAX_AUDIT_ENTRIES = 1000;

/**
 * Log an audit event
 */
export function logAuditEvent(entry: Omit<AuditEntry, 'id' | 'timestamp'>): AuditEntry {
  const fullEntry: AuditEntry = {
    ...entry,
    id: crypto.randomUUID(),
    timestamp: new Date(),
  };

  auditLog.unshift(fullEntry); // Add to beginning

  // Trim if over limit
  if (auditLog.length > MAX_AUDIT_ENTRIES) {
    auditLog.length = MAX_AUDIT_ENTRIES;
  }

  console.log(`[AUDIT] ${fullEntry.action} by ${fullEntry.actorId}${fullEntry.chatId ? ` in ${fullEntry.chatId}` : ''}: ${JSON.stringify(entry.details)}`);

  return fullEntry;
}

/**
 * Get recent audit entries
 */
export function getRecentAuditEntries(limit = 50): AuditEntry[] {
  return auditLog.slice(0, limit);
}

/**
 * Get audit entries by actor
 */
export function getAuditEntriesByActor(actorId: string, limit = 50): AuditEntry[] {
  return auditLog.filter(e => e.actorId === actorId).slice(0, limit);
}

/**
 * Get audit entries by chat
 */
export function getAuditEntriesByChat(chatId: string, limit = 50): AuditEntry[] {
  return auditLog.filter(e => e.chatId === chatId).slice(0, limit);
}

/**
 * Get audit entries by action type
 */
export function getAuditEntriesByAction(action: AuditAction, limit = 50): AuditEntry[] {
  return auditLog.filter(e => e.action === action).slice(0, limit);
}

/**
 * Format audit entry for display
 */
export function formatAuditEntry(entry: AuditEntry): string {
  const time = entry.timestamp.toISOString();
  const actor = entry.actorUsername ? `@${entry.actorUsername}` : entry.actorId;
  const chat = entry.chatId ? `[${entry.chatId}]` : '[global]';
  const success = entry.success ? '✓' : '✗';

  let text = `${success} ${time} ${chat} ${actor}: ${formatAction(entry.action)}`;

  if (entry.error) {
    text += ` - ERROR: ${entry.error}`;
  }

  return text;
}

/**
 * Format action for display
 */
function formatAction(action: AuditAction): string {
  const labels: Record<AuditAction, string> = {
    settings_change: 'Changed settings',
    provider_change: 'Changed provider',
    model_change: 'Changed model',
    latency_mode_change: 'Changed latency mode',
    persona_change: 'Changed persona',
    tone_change: 'Changed tone',
    auto_reply_toggle: 'Toggled auto-reply',
    api_key_set: 'Set API key',
    api_key_delete: 'Deleted API key',
    admin_add: 'Added admin',
    admin_remove: 'Removed admin',
    rate_limit_change: 'Changed rate limit',
    memory_add: 'Added memory',
    memory_delete: 'Deleted memory',
    event_resolve: 'Resolved event',
    self_test_run: 'Ran self-test',
    diagnostics_run: 'Ran diagnostics',
  };
  return labels[action] || action;
}

/**
 * Get audit summary
 */
export function getAuditSummary(): {
  totalEntries: number;
  byAction: Record<string, number>;
  recentActors: string[];
} {
  const byAction: Record<string, number> = {};
  const actors = new Set<string>();

  for (const entry of auditLog) {
    byAction[entry.action] = (byAction[entry.action] || 0) + 1;
    actors.add(entry.actorId);
  }

  return {
    totalEntries: auditLog.length,
    byAction,
    recentActors: Array.from(actors).slice(0, 10),
  };
}
