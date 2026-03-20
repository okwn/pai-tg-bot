/**
 * Formatting Utilities for Telegram Output
 * Provides consistent, attractive formatting for bot responses
 */

/**
 * Format a key-value pair for display
 */
export function formatKV(key: string, value: string | number | boolean): string {
  return `• <b>${escapeHtml(key)}</b>: ${escapeHtml(String(value))}`;
}

/**
 * Format a section header
 */
export function formatSection(title: string): string {
  return `\n📌 <b>${escapeHtml(title)}</b>\n`;
}

/**
 * Format a subsection header
 */
export function formatSubsection(title: string): string {
  return `\n🔹 <b>${escapeHtml(title)}</b>\n`;
}

/**
 * Format a list item with bullet
 */
export function formatListItem(text: string, indent = 0): string {
  const spaces = '  '.repeat(indent);
  return `${spaces}• ${text}`;
}

/**
 * Format a numbered list item
 */
export function formatNumberedItem(n: number, text: string, indent = 0): string {
  const spaces = '  '.repeat(indent);
  return `${spaces}${n}. ${text}`;
}

/**
 * Format a divider line
 */
export function formatDivider(char = '─', length = 40): string {
  return char.repeat(length);
}

/**
 * Format a status indicator
 */
export function formatStatus(label: string, ok: boolean, details?: string): string {
  const icon = ok ? '✅' : '❌';
  const status = ok ? 'enabled' : 'disabled';
  let text = `${icon} <b>${escapeHtml(label)}</b>: ${status}`;
  if (details) {
    text += ` ${details}`;
  }
  return text;
}

/**
 * Format a table row
 */
export function formatTableRow(columns: string[], widths: number[]): string {
  const cells = columns.map((col, i) => {
    const padded = col.padEnd(widths[i]);
    return padded.slice(0, widths[i]);
  });
  return cells.join(' │ ');
}

/**
 * Format a table header
 */
export function formatTableHeader(columns: string[], widths: number[]): string {
  const header = formatTableRow(columns, widths);
  const separator = widths.map(w => '─'.repeat(w)).join('─┼─');
  return `${header}\n${separator}`;
}

/**
 * Format a memory entry nicely
 */
export function formatMemoryEntry(
  id: number,
  content: string,
  source: string,
  createdAt: Date,
  importance?: number
): string {
  const truncated = content.length > 200 ? content.slice(0, 200) + '...' : content;
  const timeAgo = formatTimeAgo(createdAt);
  const importanceStars = importance ? '⭐'.repeat(Math.min(importance, 5)) : '';

  return [
    formatSection(`Memory #${id}`),
    `${escapeHtml(truncated)}`,
    `\n${formatListItem(`Source: ${source}`)}`,
    `${formatListItem(`Added: ${timeAgo}`)}`,
    importanceStars ? `${formatListItem(importanceStars)}` : '',
  ].filter(Boolean).join('\n');
}

/**
 * Format an event entry nicely
 */
export function formatEventEntry(
  id: number,
  title: string,
  description: string,
  status: string,
  createdAt: Date,
  resolvedAt?: Date
): string {
  const timeAgo = formatTimeAgo(createdAt);
  const statusIcon = status === 'resolved' ? '✅' : status === 'pending' ? '⏳' : '❓';

  return [
    formatSection(`Event #${id} ${statusIcon}`),
    `<b>${escapeHtml(title)}</b>`,
    description ? `${escapeHtml(description)}` : '',
    `\n${formatListItem(`Status: ${status}`)}`,
    `${formatListItem(`Created: ${timeAgo}`)}`,
    resolvedAt ? `${formatListItem(`Resolved: ${formatTimeAgo(resolvedAt)}`)}` : '',
  ].filter(Boolean).join('\n');
}

/**
 * Format time ago string
 */
export function formatTimeAgo(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffSecs = Math.floor(diffMs / 1000);
  const diffMins = Math.floor(diffSecs / 60);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 30) {
    return date.toLocaleDateString();
  } else if (diffDays > 0) {
    return `${diffDays}d ago`;
  } else if (diffHours > 0) {
    return `${diffHours}h ago`;
  } else if (diffMins > 0) {
    return `${diffMins}m ago`;
  } else {
    return 'just now';
  }
}

/**
 * Format bytes to human readable
 */
export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}

/**
 * Format milliseconds to human readable
 */
export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 3600000) return `${(ms / 60000).toFixed(1)}m`;
  return `${(ms / 3600000).toFixed(1)}h`;
}

/**
 * Escape HTML special characters
 */
export function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };
  return text.replace(/[&<>"']/g, char => map[char]);
}

/**
 * Create a code block
 */
export function formatCode(text: string, language?: string): string {
  if (language) {
    return `\`\`\`${language}\n${text}\n\`\`\``;
  }
  return `\`${text}\``;
}

/**
 * Create a quote block
 */
export function formatQuote(text: string): string {
  return text.split('\n').map(line => `> ${line}`).join('\n');
}

/**
 * Create a highlight box
 */
export function formatHighlight(text: string): string {
  return `━━━━━━━━━━━━━━━\n${text}\n━━━━━━━━━━━━━━━`;
}

/**
 * Format a progress bar
 */
export function formatProgressBar(current: number, max: number, width = 20): string {
  const filled = Math.round((current / max) * width);
  const empty = width - filled;
  return '█'.repeat(filled) + '░'.repeat(empty);
}

/**
 * Truncate text with ellipsis
 */
export function truncate(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength - 3) + '...';
}
