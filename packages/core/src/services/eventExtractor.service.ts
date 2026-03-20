import { messageRepository } from '../repositories/message.repository.js';
import { eventService, type AddEventOptions } from './event.service.js';
import type { EventType } from '@pai/db';

interface ExtractedEvent {
  eventType: EventType;
  title: string;
  description?: string;
  eventDate?: Date;
  deadlineDate?: Date;
  confidence: number;
}

/**
 * Event extraction patterns
 * These are simple regex-based patterns - in production, use LLM-based extraction
 */
const EVENT_PATTERNS = {
  // Deadlines: "by Friday", "until tomorrow", "deadline: ..."
  deadline: [
    /(?:by|until|before)\s+(.+?)(?:\s|$|\.)/i,
    /deadline[:\s]+(.+?)(?:\s|$|\.)/i,
    /due[:\s]+(.+?)(?:\s|$|\.)/i,
  ],

  // Meetings: "meeting at ...", "call at ...", "let's meet ..."
  meeting: [
    /meeting(?:\s+at|\s+on|\s+)?(.+?)(?:\s+at\s+\d|\s*$|\.)/i,
    /call(?:\s+at|\s+with)?(.+?)(?:\s+at\s+\d|\s*$|\.)/i,
    /let's\s+meet(.+?)(?:\s+at\s+\d|\s*$|\.)/i,
    /video\s+call(.+?)(?:\s+at\s+\d|\s*$|\.)/i,
  ],

  // Decisions: "decided to", "we will", "going with"
  decision: [
    /decided\s+(?:to\s+)?(.+?)(?:\s*\.|,|$)/i,
    /we\s+(?:will|are\s+going\s+to)\s+(.+?)(?:\s*\.|,|$)/i,
    /going\s+with\s+(.+?)(?:\s*\.|,|$)/i,
    /agreed?\s+to\s+(.+?)(?:\s*\.|,|$)/i,
    /let's\s+(?:go\s+with|use|do)\s+(.+?)(?:\s*\.|,|$)/i,
  ],

  // Action items: "TODO:", "action item:", "need to", "should"
  action_item: [
    /(?:todo|task|action(?:\s+item)?)[:\s]+(.+?)(?:\s*\.|,|$)/i,
    /need\s+to\s+(.+?)(?:\s*\.|,|$)/i,
    /should\s+(.+?)(?:\s*\.|,|$)/i,
    /must\s+(.+?)(?:\s*\.|,|$)/i,
    /someone\s+should\s+(.+?)(?:\s*\.|,|$)/i,
  ],

  // Announcements: "announcing", "happy to announce", "news:"
  announcement: [
    /(?:happy\s+to\s+)?announce[s]?\s+(?:that\s+)?(.+?)(?:\s*\.|,|$)/i,
    /news[:\s]+(.+?)(?:\s*\.|,|$)/i,
    /update[:\s]+(.+?)(?:\s*\.|,|$)/i,
    /introducing\s+(.+?)(?:\s*\.|,|$)/i,
  ],

  // Questions: "who can", "can someone", "does anyone"
  question: [
    /who\s+can\s+(.+?)(?:\s*\?|,|$)/i,
    /can\s+(?:someone|anyone|you)\s+(.+?)(?:\s*\?|,|$)/i,
    /does\s+anyone\s+(.+?)(?:\s*\?|,|$)/i,
    /could\s+(?:someone|anyone)\s+(.+?)(?:\s*\?|,|$)/i,
    /\?$/m,
  ],
};

// Time expressions
const TIME_PATTERNS = [
  /(?:at|on|by)\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)/i,
  /(?:at|on|by)\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)/i,
  /(?:at|on|by)\s+(tomorrow|today|tonight|next\s+week)/i,
];

/**
 * Event extraction service
 * Identifies candidate events from chat messages
 */
export class EventExtractorService {
  /**
   * Extract events from a message
   * Returns array of candidate events with confidence scores
   */
  extractFromText(text: string): ExtractedEvent[] {
    const events: ExtractedEvent[] = [];

    // Check each pattern type
    for (const [eventType, patterns] of Object.entries(EVENT_PATTERNS)) {
      for (const pattern of patterns) {
        const match = text.match(pattern);
        if (match && match[1]) {
          const title = this.cleanTitle(match[1].trim());
          if (title.length > 3) {
            events.push({
              eventType: eventType as EventType,
              title,
              description: match[0],
              confidence: this.calculateConfidence(match[0], text),
            });
            break; // Only take first match per type
          }
        }
      }
    }

    // Check for time expressions
    for (const timePattern of TIME_PATTERNS) {
      const timeMatch = text.match(timePattern);
      if (timeMatch) {
        const timeExpr = timeMatch[1] || timeMatch[0];
        // Add time to existing events as dates
        for (const event of events) {
          if (!event.eventDate) {
            event.eventDate = this.parseTimeExpression(timeExpr);
            if (event.eventType === 'deadline') {
              event.deadlineDate = event.eventDate;
            }
          }
        }
      }
    }

    return events;
  }

  /**
   * Extract events from recent messages
   */
  async extractFromRecentMessages(telegramChatId: string, limit = 20): Promise<ExtractedEvent[]> {
    const messages = await messageRepository.getLastN(telegramChatId, limit);
    const allEvents: ExtractedEvent[] = [];

    for (const msg of messages) {
      if (msg.role === 'user') {
        const events = this.extractFromText(msg.content);
        allEvents.push(...events);
      }
    }

    return this.deduplicateEvents(allEvents);
  }

  /**
   * Process and store events from a message
   */
  async processMessage(
    groupId: number,
    telegramMessageId: string,
    text: string,
    userId?: string
  ): Promise<number> {
    const extracted = this.extractFromText(text);
    let storedCount = 0;

    for (const event of extracted) {
      if (event.confidence >= 40) {
        await eventService.addEvent({
          groupId,
          telegramMessageId,
          eventType: event.eventType,
          title: event.title,
          description: event.description,
          eventDate: event.eventDate,
          deadlineDate: event.deadlineDate,
          createdBy: userId,
          confidence: event.confidence,
          source: 'auto_extracted',
        });
        storedCount++;
      }
    }

    return storedCount;
  }

  /**
   * Clean extracted title
   */
  private cleanTitle(title: string): string {
    return title
      .replace(/^[.,:;!\?]+/, '') // Remove leading punctuation
      .replace(/[.,:;!\?]+$/, '') // Remove trailing punctuation
      .replace(/\s+/g, ' ') // Normalize whitespace
      .trim();
  }

  /**
   * Calculate confidence based on pattern match quality
   */
  private calculateConfidence(match: string, fullText: string): number {
    let confidence = 50; // Base confidence

    // Higher confidence for explicit markers
    if (/\b(todo|task|deadline|meeting|call|announce)\b/i.test(fullText)) {
      confidence += 20;
    }

    // Higher confidence for specific time expressions
    if (/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(match)) {
      confidence += 15;
    }

    // Higher confidence for time with AM/PM
    if (/\d{1,2}:\d{2}\s*(?:am|pm)/i.test(match)) {
      confidence += 10;
    }

    // Lower confidence for very short matches
    if (match.length < 10) {
      confidence -= 20;
    }

    return Math.min(100, Math.max(0, confidence));
  }

  /**
   * Parse time expression to Date
   */
  private parseTimeExpression(timeExpr: string): Date {
    const now = new Date();
    const lowerTime = timeExpr.toLowerCase();

    // Today
    if (lowerTime.includes('today')) {
      return now;
    }

    // Tomorrow
    if (lowerTime.includes('tomorrow')) {
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      return tomorrow;
    }

    // Next week
    if (lowerTime.includes('next week')) {
      const nextWeek = new Date(now);
      nextWeek.setDate(nextWeek.getDate() + 7);
      return nextWeek;
    }

    // Day of week
    const days: Record<string, number> = {
      sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
    };
    for (const [day, num] of Object.entries(days)) {
      if (lowerTime.includes(day)) {
        const targetDay = new Date(now);
        const currentDay = now.getDay();
        let daysUntil = num - currentDay;
        if (daysUntil <= 0) daysUntil += 7;
        targetDay.setDate(targetDay.getDate() + daysUntil);
        return targetDay;
      }
    }

    // Time (e.g., "3pm", "14:30")
    const timeMatch = timeExpr.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i);
    if (timeMatch) {
      let hours = parseInt(timeMatch[1], 10);
      const minutes = parseInt(timeMatch[2] || '0', 10);
      const ampm = timeMatch[3]?.toLowerCase();

      if (ampm === 'pm' && hours < 12) hours += 12;
      if (ampm === 'am' && hours === 12) hours = 0;

      const result = new Date(now);
      result.setHours(hours, minutes, 0, 0);
      return result;
    }

    return now;
  }

  /**
   * Deduplicate similar events
   */
  private deduplicateEvents(events: ExtractedEvent[]): ExtractedEvent[] {
    const seen = new Map<string, ExtractedEvent>();

    for (const event of events) {
      const key = event.title.toLowerCase().substring(0, 50);
      const existing = seen.get(key);

      if (!existing || event.confidence > existing.confidence) {
        seen.set(key, event);
      }
    }

    return Array.from(seen.values());
  }
}

export const eventExtractorService = new EventExtractorService();
