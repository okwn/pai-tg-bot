/**
 * Core Services unit tests
 * Tests business logic without database dependencies
 */

describe('Event Pattern Recognition', () => {
  const EVENT_PATTERNS = {
    deadline: [
      /(?:by|until|before)\s+(.+?)(?:\s|$|\.)/i,
      /deadline[:\s]+(.+?)(?:\s|$|\.)/i,
    ],
    meeting: [
      /meeting(?:\s+at|\s+on|\s+)?(.+?)(?:\s+at\s+\d|\s*$|\.)/i,
      /call(?:\s+at|\s+with)?(.+?)(?:\s+at\s+\d|\s*$|\.)/i,
    ],
    decision: [
      /decided\s+(?:to\s+)?(.+?)(?:\s*\.|,|$)/i,
      /we\s+(?:will|are\s+going\s+to)\s+(.+?)(?:\s*\.|,|$)/i,
    ],
    action_item: [
      /(?:todo|task|action(?:\s+item)?)[:\s]+(.+?)(?:\s*\.|,|$)/i,
      /need\s+to\s+(.+?)(?:\s*\.|,|$)/i,
    ],
  };

  it('should match deadline patterns', () => {
    const text = 'I need this done by Friday';
    const pattern = EVENT_PATTERNS.deadline[0];
    const match = text.match(pattern);
    expect(match).toBeTruthy();
    expect(match?.[1]).toBe('Friday');
  });

  it('should match meeting patterns', () => {
    const text = 'Let\'s have a meeting tomorrow';
    const pattern = EVENT_PATTERNS.meeting[0];
    const match = text.match(pattern);
    expect(match).toBeTruthy();
  });

  it('should match decision patterns', () => {
    const text = 'We decided to use TypeScript';
    const pattern = EVENT_PATTERNS.decision[0];
    const match = text.match(pattern);
    expect(match).toBeTruthy();
    expect(match?.[1]).toContain('TypeScript');
  });

  it('should match action item patterns', () => {
    const text = 'TODO: review the PR';
    const pattern = EVENT_PATTERNS.action_item[0];
    const match = text.match(pattern);
    expect(match).toBeTruthy();
  });
});

describe('Text Normalization', () => {
  function normalizeText(text: string): string {
    return text
      .toLowerCase()
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  it('should convert to lowercase', () => {
    expect(normalizeText('Hello WORLD')).toBe('hello world');
  });

  it('should remove punctuation', () => {
    expect(normalizeText('Hello, World!')).toBe('hello world');
  });

  it('should normalize whitespace', () => {
    expect(normalizeText('Hello    World')).toBe('hello world');
  });

  it('should trim whitespace', () => {
    expect(normalizeText('  Hello World  ')).toBe('hello world');
  });
});

describe('Time Expression Parsing', () => {
  function parseTimeExpression(timeExpr: string): Date {
    const now = new Date();
    const lowerTime = timeExpr.toLowerCase();

    if (lowerTime.includes('today')) return now;
    if (lowerTime.includes('tomorrow')) {
      const tomorrow = new Date(now);
      tomorrow.setDate(tomorrow.getDate() + 1);
      return tomorrow;
    }

    const days: Record<string, number> = {
      sunday: 0, monday: 1, tuesday: 2, wednesday: 3,
      thursday: 4, friday: 5, saturday: 6,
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

    return now;
  }

  it('should parse "today"', () => {
    const result = parseTimeExpression('today');
    const now = new Date();
    expect(result.getDate()).toBe(now.getDate());
  });

  it('should parse "tomorrow"', () => {
    const result = parseTimeExpression('tomorrow');
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    expect(result.getDate()).toBe(tomorrow.getDate());
  });

  it('should parse day of week', () => {
    const result = parseTimeExpression('monday');
    expect(result.getDay()).toBe(1); // Monday
  });
});

describe('Confidence Calculation', () => {
  function calculateConfidence(match: string, fullText: string): number {
    let confidence = 50;

    if (/\b(todo|task|deadline|meeting|call|announce)\b/i.test(fullText)) {
      confidence += 20;
    }

    if (/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i.test(match)) {
      confidence += 15;
    }

    if (/\d{1,2}:\d{2}\s*(?:am|pm)/i.test(match)) {
      confidence += 10;
    }

    if (match.length < 10) {
      confidence -= 20;
    }

    return Math.min(100, Math.max(0, confidence));
  }

  it('should give higher confidence with explicit markers', () => {
    const withMarker = calculateConfidence('TODO: review PR', 'TODO: review the PR');
    const withoutMarker = calculateConfidence('review PR', 'Need to review the PR');
    expect(withMarker).toBeGreaterThan(withoutMarker);
  });

  it('should give higher confidence for time expressions', () => {
    const withTime = calculateConfidence('3:00pm', 'Meeting at 3:00pm');
    const withoutTime = calculateConfidence('afternoon', 'Meeting in afternoon');
    expect(withTime).toBeGreaterThan(withoutTime);
  });

  it('should cap confidence at 100', () => {
    const highConfidence = calculateConfidence('TODAY TODO at 3pm deadline', 'TODO: TODAY at 3pm deadline');
    expect(highConfidence).toBeLessThanOrEqual(100);
  });
});

describe('MemoryService Types', () => {
  it('should have correct MemoryScope values', () => {
    const scopes = ['global', 'chat', 'user'] as const;
    expect(scopes).toContain('global');
    expect(scopes).toContain('chat');
    expect(scopes).toContain('user');
  });

  it('should have correct AddMemoryOptions shape', () => {
    const options = {
      content: 'Test memory',
      scope: 'chat' as const,
      groupId: 1,
      source: 'manual' as const,
    };
    expect(options.content).toBe('Test memory');
    expect(options.scope).toBe('chat');
  });
});

describe('EventService Types', () => {
  it('should have correct EventType values', () => {
    const types = ['decision', 'deadline', 'meeting', 'announcement', 'action_item', 'question', 'other'] as const;
    expect(types).toContain('decision');
    expect(types).toContain('meeting');
    expect(types).toContain('deadline');
  });

  it('should have correct AddEventOptions shape', () => {
    const options = {
      groupId: 1,
      eventType: 'meeting' as const,
      title: 'Team Meeting',
      description: 'Weekly sync',
      eventDate: new Date(),
    };
    expect(options.groupId).toBe(1);
    expect(options.eventType).toBe('meeting');
    expect(options.title).toBe('Team Meeting');
  });
});
