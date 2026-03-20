/**
 * Prompt Builder and Context Builder
 * Combines recent messages, relevant memory, events, settings, and persona into prompts
 */

import type { ToneType, PersonaConfig, ToneConfig } from './persona.service.js';
import { getCurrentPersona, getCurrentToneConfig } from './persona.service.js';

export interface MemoryContext {
  id: number;
  content: string;
  scope: 'global' | 'chat' | 'user';
  relevance?: number;
}

export interface EventContext {
  id: number;
  title: string;
  eventType: string;
  description?: string;
  eventDate?: Date;
  resolved: boolean;
  relevance?: number;
}

export interface MessageContext {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  userName?: string;
  timestamp: Date;
}

export interface ChatSettings {
  autoReplyEnabled: boolean;
  latencyMode: string;
}

export interface PromptContext {
  persona: PersonaConfig;
  tone: ToneType;
  toneConfig: ToneConfig;
  messages: MessageContext[];
  memories: MemoryContext[];
  events: EventContext[];
  settings: ChatSettings;
  currentTime: Date;
  chatTitle?: string;
}

export type PromptTemplateType =
  | 'casual_reply'
  | 'assistant_help'
  | 'event_recall'
  | 'memory_aware_answer'
  | 'admin_settings';

/**
 * Build the system prompt from persona and context
 */
export function buildSystemPrompt(context: PromptContext): string {
  const { persona, tone, toneConfig, settings, chatTitle } = context;

  const toneInstructions = buildToneInstructions(toneConfig);
  const personaInstructions = persona.instructions;

  let systemPrompt = `${personaInstructions}

${toneInstructions}

${toneConfig.showsEmpathy ? 'Show empathy where appropriate.' : ''}
${toneConfig.includesQuestions ? 'Ask clarifying questions if needed.' : 'Be direct and to the point.'}

Current settings:
${settings.autoReplyEnabled ? '- Auto-reply: ON' : '- Auto-reply: OFF'}
- Latency mode: ${settings.latencyMode}
${chatTitle ? `- Chat: ${chatTitle}` : ''}

Remember: Sound human. Avoid corporate or repetitive AI phrases. Keep responses ${toneConfig.sentenceStyle === 'short' ? 'very brief' : toneConfig.sentenceStyle === 'medium' ? 'moderate in length' : 'thorough but not excessive'}.`;

  return systemPrompt;
}

/**
 * Build tone-specific instructions
 */
function buildToneInstructions(toneConfig: ToneConfig): string {
  switch (toneConfig.type) {
    case 'warm':
      return `You are in WARM mode. Be friendly, approachable, and genuine. Use casual language. Show you care about the conversation.`;

    case 'concise':
      return `You are in CONCISE mode. Be brief and direct. Cut unnecessary words. Answer only what was asked. No fluff.`;

    case 'playful':
      return `You are in PLAYFUL mode. Be fun and light. Use humor appropriately. Keep the energy up. Don't be afraid to be witty.`;

    case 'serious':
      return `You are in SERIOUS mode. Be thoughtful and precise. Focus on accuracy. Avoid jokes or casual banter.`;

    default:
      return '';
  }
}

/**
 * Build a casual reply prompt
 */
export function buildCasualReplyPrompt(context: PromptContext, userMessage: string): string {
  const system = buildSystemPrompt(context);
  const recentMessages = buildRecentMessagesSection(context.messages);
  const memorySection = buildMemorySection(context.memories);

  return `${system}

${recentMessages}

${memorySection}

The user said: "${userMessage}"

${getResponseStyle(context.toneConfig)}`;
}

/**
 * Build an assistant help prompt
 */
export function buildAssistantHelpPrompt(context: PromptContext, userMessage: string): string {
  const system = buildSystemPrompt(context);
  const recentMessages = buildRecentMessagesSection(context.messages);

  return `${system}

${recentMessages}

The user is asking for help: "${userMessage}"

Provide a helpful, accurate response. ${context.toneConfig.includesQuestions ? 'If unclear, ask questions to better understand.' : 'Be direct.'}

${getResponseStyle(context.toneConfig)}`;
}

/**
 * Build an event recall prompt
 */
export function buildEventRecallPrompt(context: PromptContext, userMessage: string): string {
  const system = buildSystemPrompt(context);
  const eventsSection = buildEventsSection(context.events);

  return `${system}

${eventsSection}

User asks: "${userMessage}"

${context.events.length > 0
    ? 'Recall relevant events from above. If none are relevant, say so naturally.'
    : 'There are no stored events. Let the user know if this seems relevant.'
}

${getResponseStyle(context.toneConfig)}`;
}

/**
 * Build a memory-aware answer prompt
 */
export function buildMemoryAwarePrompt(context: PromptContext, userMessage: string): string {
  const system = buildSystemPrompt(context);
  const memorySection = buildMemorySection(context.memories);
  const recentMessages = buildRecentMessagesSection(context.messages);

  return `${system}

${memorySection}

${recentMessages}

User says: "${userMessage}"

Use the memories above to inform your response if relevant. If not relevant, just answer naturally.

${getResponseStyle(context.toneConfig)}`;
}

/**
 * Build admin settings confirmation prompt
 */
export function buildAdminSettingsPrompt(context: PromptContext, action: string): string {
  const system = buildSystemPrompt(context);

  return `${system}

An admin action was performed: "${action}"

Confirm this action in a clear, brief way. No need for excessive explanation.`;
}

/**
 * Build recent messages section
 */
function buildRecentMessagesSection(messages: MessageContext[]): string {
  if (messages.length === 0) return '';

  const formatted = messages
    .slice(0, 10) // Last 10 messages
    .map(m => {
      const name = m.userName || (m.role === 'assistant' ? 'Pai' : 'User');
      const prefix = m.role === 'system' ? '[System]' : '';
      return `${prefix}${name}: ${m.content}`;
    })
    .join('\n');

  return `Recent conversation:\n${formatted}`;
}

/**
 * Build memory section
 */
function buildMemorySection(memories: MemoryContext[]): string {
  if (memories.length === 0) return '';

  const formatted = memories
    .slice(0, 5) // Top 5 relevant memories
    .map(m => {
      const scopeTag = m.scope === 'global' ? '[Global]' : m.scope === 'user' ? '[Personal]' : '[Chat]';
      return `${scopeTag} ${m.content}`;
    })
    .join('\n');

  return `Relevant memories:\n${formatted}`;
}

/**
 * Build events section
 */
function buildEventsSection(events: EventContext[]): string {
  if (events.length === 0) return '';

  const formatted = events
    .slice(0, 5) // Top 5 relevant events
    .map(e => {
      const status = e.resolved ? '[Resolved]' : '[Active]';
      const date = e.eventDate ? ` (${e.eventDate.toLocaleDateString()})` : '';
      return `${status} ${e.eventType}: ${e.title}${e.description ? ` - ${e.description}` : ''}${date}`;
    })
    .join('\n');

  return `Stored events:\n${formatted}`;
}

/**
 * Get response style guidelines
 */
function getResponseStyle(toneConfig: ToneConfig): string {
  const lengthGuideline =
    toneConfig.sentenceStyle === 'short'
      ? 'Keep it to 1-2 sentences max.'
      : toneConfig.sentenceStyle === 'medium'
      ? 'Aim for 2-4 sentences or a short paragraph.'
      : 'Use paragraphs if needed but stay focused.';

  const emojiGuideline = buildEmojiGuideline(toneConfig);

  return `Style: ${lengthGuideline} ${emojiGuideline}`;
}

/**
 * Build emoji usage guideline
 */
function buildEmojiGuideline(toneConfig: ToneConfig): string {
  switch (toneConfig.emojiFrequency) {
    case 'none':
      return 'No emoji.';
    case 'sparse':
      return 'Sparse emoji ok for emphasis.';
    case 'moderate':
      return 'Light emoji use is fine.';
    case 'frequent':
      return 'Emoji can be used naturally.';
    default:
      return '';
  }
}

/**
 * Build the full prompt based on template type
 */
export function buildPrompt(
  templateType: PromptTemplateType,
  context: PromptContext,
  userMessage: string,
  additionalContext?: string
): string {
  switch (templateType) {
    case 'casual_reply':
      return buildCasualReplyPrompt(context, userMessage);

    case 'assistant_help':
      return buildAssistantHelpPrompt(context, userMessage);

    case 'event_recall':
      return buildEventRecallPrompt(context, userMessage);

    case 'memory_aware_answer':
      return buildMemoryAwarePrompt(context, userMessage);

    case 'admin_settings':
      return buildAdminSettingsPrompt(context, userMessage);

    default:
      return buildCasualReplyPrompt(context, userMessage);
  }
}

/**
 * Detect what type of prompt is needed based on context
 */
export function detectPromptType(
  userMessage: string,
  hasRelevantMemory: boolean,
  hasRelevantEvents: boolean
): PromptTemplateType {
  const lower = userMessage.toLowerCase();

  // Event-related queries
  if (
    lower.includes('event') ||
    lower.includes('meeting') ||
    lower.includes('deadline') ||
    lower.includes('decision') ||
    lower.includes('remember')
  ) {
    return 'event_recall';
  }

  // Memory-related queries
  if (lower.includes('remember') || lower.includes('forget') || lower.includes('what do you know')) {
    if (hasRelevantMemory) return 'memory_aware_answer';
  }

  // Help requests
  if (
    lower.includes('help') ||
    lower.includes('how do') ||
    lower.includes('how can') ||
    lower.includes('can you')
  ) {
    return 'assistant_help';
  }

  // Admin/settings
  if (lower.includes('set') || lower.includes('config') || lower.includes('setting')) {
    return 'admin_settings';
  }

  // Default to casual
  return 'casual_reply';
}

/**
 * Truncate message content to fit context window
 */
export function truncateForContext(
  content: string,
  maxLength: number,
  persona: PersonaConfig
): string {
  if (content.length <= maxLength) return content;

  // Leave room for attribution
  const effectiveMax = maxLength - 20;
  return content.slice(0, effectiveMax) + '...';
}
