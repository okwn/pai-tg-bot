/**
 * Reply Execution Pipeline
 * Handles reply generation, length control, tone finalization, and delivery
 */

import type { ToneType, ToneConfig } from './persona.service.js';
import { getCurrentPersona, getCurrentToneConfig, applyToneToResponse } from './persona.service.js';
import type { LLMMessage, LLMResponse } from '@pai/providers';

export interface ReplyOptions {
  tone?: ToneType;
  maxLength?: number;
  templateType?: 'casual_reply' | 'assistant_help' | 'event_recall' | 'memory_aware_answer' | 'admin_settings';
}

export interface ReplyResult {
  content: string;
  model: string;
  provider: string;
  latencyMs: number;
  tokenUsage?: {
    input: number;
    output: number;
  };
}

export interface ReplyDraft {
  content: string;
  finalContent: string;
  isEdited: boolean;
  timestamp: Date;
}

/**
 * AI phrase patterns to avoid in responses
 */
const AI_PHRASES_TO_AVOID = [
  "as an AI",
  "as a language model",
  "I'm an AI",
  "I'm just an AI",
  "I was trained",
  "my knowledge cutoff",
  "please note that",
  "I cannot",
  "I don't have the ability",
  "please feel free to",
  "I'd be happy to",
  "Of course!",
  "Certainly!",
  "Here's what I think",
  "In my opinion",
  "As for me",
  "Based on my understanding",
  "According to my programming",
];

/**
 * Words that sound robotic/corporate
 */
const CORPORATE_PHRASES = [
  "leverage",
  "synergy",
  "circle back",
  "touch base",
  "move the needle",
  "going forward",
  "at the end of the day",
  "with all due respect",
  "I hope this helps",
  "Please don't hesitate",
];

const HUMAN_ALTERNATIVES: Record<string, string> = {
  "leverage": "use",
  "synergy": " teamwork",
  "circle back": "follow up",
  "touch base": "check in",
  "move the needle": "make progress",
  "going forward": "from now on",
  "at the end of the day": "ultimately",
  "with all due respect": " respectfully",
  "I hope this helps": "Let me know if you need more",
  "Please don't hesitate": "Feel free to",
};

/**
 * Post-process the raw LLM response
 */
export function postProcessResponse(
  rawResponse: string,
  toneConfig?: ToneConfig
): string {
  let processed = rawResponse.trim();

  // Remove AI phrases
  for (const phrase of AI_PHRASES_TO_AVOID) {
    processed = processed.replace(new RegExp(phrase, 'gi'), '');
  }

  // Replace corporate phrases with human alternatives
  for (const [corp, human] of Object.entries(HUMAN_ALTERNATIVES)) {
    processed = processed.replace(new RegExp(corp, 'gi'), human);
  }

  // Remove multiple spaces
  processed = processed.replace(/\s+/g, ' ');

  // Fix common punctuation issues
  processed = processed.replace(/\.\./g, '.');
  processed = processed.replace(/\?\./g, '?');
  processed = processed.replace(/,\./g, ',');

  // Apply tone if specified
  if (toneConfig) {
    processed = applyToneToResponse(processed, toneConfig.type);
  }

  // Ensure it doesn't start with common AI-starters
  const startPatterns = [
    /^so,?\s+/i,
    /^well,?\s+/i,
    /^actually,?\s+/i,
    /^basically,?\s+/i,
    /^literally,?\s+/i,
  ];

  for (const pattern of startPatterns) {
    if (pattern.test(processed)) {
      // Keep the match but ensure it's followed by something meaningful
      processed = processed.replace(pattern, '');
    }
  }

  return processed.trim();
}

/**
 * Control reply length based on tone and context
 */
export function controlReplyLength(
  content: string,
  toneConfig: ToneConfig,
  maxLength?: number
): string {
  let result = content;

  // Hard limit
  const limit = maxLength || toneConfig.maxReplyLength;

  if (result.length <= limit) return result;

  // Find a good breaking point
  // Try to end at sentence boundary
  const truncated = result.slice(0, limit);

  // Find last sentence break
  const lastPeriod = truncated.lastIndexOf('.');
  const lastQuestion = truncated.lastIndexOf('?');
  const lastExclaim = truncated.lastIndexOf('!');

  const lastBreak = Math.max(lastPeriod, lastQuestion, lastExclaim);

  if (lastBreak > limit * 0.6) {
    // If we're at least 60% through, end at sentence
    result = truncated.slice(0, lastBreak + 1);
  } else {
    // Otherwise, cut at word boundary
    const lastSpace = truncated.lastIndexOf(' ');
    if (lastSpace > limit * 0.7) {
      result = truncated.slice(0, lastSpace) + '...';
    } else {
      result = truncated + '...';
    }
  }

  return result;
}

/**
 * Check if two responses are too similar (duplicate suppression)
 */
export function isDuplicateResponse(
  newResponse: string,
  previousResponses: string[]
): boolean {
  const normalized = normalizeForComparison(newResponse);

  for (const prev of previousResponses) {
    const prevNormalized = normalizeForComparison(prev);

    // Calculate simple similarity
    const similarity = calculateSimilarity(normalized, prevNormalized);
    if (similarity > 0.85) {
      return true;
    }
  }

  return false;
}

/**
 * Normalize string for comparison
 */
function normalizeForComparison(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Calculate simple similarity between two strings
 */
function calculateSimilarity(str1: string, str2: string): number {
  if (str1 === str2) return 1;
  if (str1.length < 2 || str2.length < 2) return 0;

  // Simple word overlap
  const words1 = new Set(str1.split(' '));
  const words2 = new Set(str2.split(' '));

  const intersection = new Set([...words1].filter(x => words2.has(x)));
  const union = new Set([...words1, ...words2]);

  return intersection.size / union.size;
}

/**
 * Finalize the reply - apply all processing
 */
export function finalizeReply(
  rawResponse: string,
  toneConfig?: ToneConfig,
  maxLength?: number,
  previousResponses: string[] = []
): string {
  // Post-process
  let processed = postProcessResponse(rawResponse, toneConfig);

  // Check for duplicates
  if (previousResponses.length > 0) {
    const normalized = normalizeForComparison(processed);
    for (const prev of previousResponses) {
      const prevNorm = normalizeForComparison(prev);
      if (calculateSimilarity(normalized, prevNorm) > 0.7) {
        // Too similar - make it more different
        const sentences = processed.split(/[.!?]+/).filter(s => s.trim());
        if (sentences.length > 1) {
          // Just use the first sentence
          processed = sentences[0].trim() + '.';
        }
      }
    }
  }

  // Control length
  processed = controlReplyLength(processed, toneConfig || getCurrentToneConfig(), maxLength);

  return processed;
}

/**
 * Draft a reply - for perceived responsiveness
 * Shows typing indicator, then refines
 */
export async function draftReply(
  generateFn: () => Promise<string>,
  refineFn?: (draft: string) => Promise<string>,
  delayMs: number = 300
): Promise<ReplyDraft> {
  const startTime = Date.now();
  const timestamp = new Date();

  // Initial draft
  let draft = await generateFn();
  let isEdited = false;

  // Optional refinement for better quality
  if (refineFn && draft.length > 50) {
    // Small delay for perceived responsiveness
    await new Promise(resolve => setTimeout(resolve, delayMs));

    const refined = await refineFn(draft);
    if (refined !== draft) {
      draft = refined;
      isEdited = true;
    }
  }

  return {
    content: draft,
    finalContent: draft,
    isEdited,
    timestamp,
  };
}

/**
 * Build a context-aware LLM message array
 */
export function buildLLMMessages(
  systemPrompt: string,
  conversationHistory: Array<{ role: 'user' | 'assistant'; content: string }>,
  currentMessage: string
): LLMMessage[] {
  const messages: LLMMessage[] = [
    { role: 'system', content: systemPrompt },
  ];

  // Add conversation history (last 10 messages max)
  for (const msg of conversationHistory.slice(-10)) {
    messages.push({
      role: msg.role as 'user' | 'assistant',
      content: msg.content,
    });
  }

  // Add current message
  messages.push({ role: 'user', content: currentMessage });

  return messages;
}

/**
 * Calculate a "do not answer" score
 * Higher = should not answer
 */
export function calculateDoNotAnswerScore(
  message: string,
  recentResponses: string[]
): { score: number; reasons: string[] } {
  const reasons: string[] = [];
  const lower = message.toLowerCase();
  let score = 0;

  // Check for self-referential questions
  if (lower.includes('what do you think about yourself')) {
    score += 30;
    reasons.push('self-referential');
  }

  // Check for fishing for compliments
  if (lower.includes('am i') && (lower.includes('cool') || lower.includes('smart') || lower.includes('good'))) {
    score += 25;
    reasons.push('fishing for compliments');
  }

  // Check for very short messages
  if (message.trim().length < 5) {
    score += 20;
    reasons.push('too short');
  }

  // Check for duplicate recent responses
  if (isDuplicateResponse(message, recentResponses.slice(-3))) {
    score += 40;
    reasons.push('similar to recent response');
  }

  // Check for already-answered topics
  if (recentResponses.length > 0) {
    const lastResponse = recentResponses[recentResponses.length - 1];
    const responseTopics = extractTopics(lastResponse);
    const messageTopics = extractTopics(message);

    const overlap = responseTopics.filter(t => messageTopics.includes(t));
    if (overlap.length > 0 && messageTopics.length <= 2) {
      score += 35;
      reasons.push('same topic as last response');
    }
  }

  return { score, reasons };
}

/**
 * Extract simple topics from text
 */
function extractTopics(text: string): string[] {
  const words = text.toLowerCase().split(/\s+/);
  const stopWords = new Set(['the', 'a', 'an', 'is', 'are', 'was', 'were', 'i', 'you', 'he', 'she', 'it', 'we', 'they', 'this', 'that', 'what', 'how', 'why']);
  return words.filter(w => w.length > 4 && !stopWords.has(w));
}

/**
 * Determine if Pai should answer based on do-not-answer score
 */
export function shouldNotAnswer(message: string, recentResponses: string[] = []): { answer: boolean; reasons: string[] } {
  const { score, reasons } = calculateDoNotAnswerScore(message, recentResponses);

  // Threshold: don't answer if score > 60
  return {
    answer: score <= 60,
    reasons,
  };
}

/**
 * Get a short acknowledgment response when not fully answering
 */
export function getFallbackResponse(context: 'mention' | 'general'): string {
  const acknowledgments = [
    "Hm, interesting point.",
    "I see what you mean.",
    "That's worth thinking about.",
    "Mhm.",
    "Got it.",
    "Fair point.",
    "I hear you.",
  ];

  const gentleDeflections = [
    "I'll leave that one to you humans 😅",
    "That's a question for the group!",
    "Not sure I have a good answer there.",
    "What do others think?",
  ];

  if (context === 'mention') {
    return acknowledgments[Math.floor(Math.random() * acknowledgments.length)];
  }

  return gentleDeflections[Math.floor(Math.random() * gentleDeflections.length)];
}
