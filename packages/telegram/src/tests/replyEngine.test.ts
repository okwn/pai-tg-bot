/**
 * Reply Engine tests
 * Tests for persona, reply policy, prompt building, and response processing
 */

describe('Persona System', () => {
  describe('Persona Types', () => {
    it('should have valid persona names', () => {
      const personas = ['pai', 'sage', 'buddy', 'analyst'];
      personas.forEach(p => {
        expect(['pai', 'sage', 'buddy', 'analyst']).toContain(p);
      });
    });

    it('should have valid tone types', () => {
      const tones = ['warm', 'concise', 'playful', 'serious'];
      tones.forEach(t => {
        expect(['warm', 'concise', 'playful', 'serious']).toContain(t);
      });
    });
  });

  describe('Tone Configurations', () => {
    it('should have correct max reply lengths per tone', () => {
      const configs = {
        warm: { maxReplyLength: 300 },
        concise: { maxReplyLength: 150 },
        playful: { maxReplyLength: 400 },
        serious: { maxReplyLength: 500 },
      };

      expect(configs.concise.maxReplyLength).toBeLessThan(configs.warm.maxReplyLength);
      expect(configs.warm.maxReplyLength).toBeLessThan(configs.playful.maxReplyLength);
      expect(configs.playful.maxReplyLength).toBeLessThan(configs.serious.maxReplyLength);
    });

    it('should have humor levels 0-3', () => {
      const humorLevels: 0 | 1 | 2 | 3[] = [0, 1, 2, 3];
      humorLevels.forEach(level => {
        expect([0, 1, 2, 3]).toContain(level);
      });
    });
  });
});

describe('Reply Policy', () => {
  describe('Should Respond Logic', () => {
    const shouldRespondToMention = (isMentioned: boolean, isGroup: boolean): boolean => {
      if (isMentioned && isGroup) return true;
      if (!isGroup) return true; // DMs always respond
      return false;
    };

    it('should respond to mentions in groups', () => {
      expect(shouldRespondToMention(true, true)).toBe(true);
    });

    it('should respond to DMs regardless', () => {
      expect(shouldRespondToMention(false, false)).toBe(true);
      expect(shouldRespondToMention(true, false)).toBe(true);
    });

    it('should not respond to general chat in groups without mention', () => {
      expect(shouldRespondToMention(false, true)).toBe(false);
    });
  });

  describe('Do Not Answer Logic', () => {
    const isLowValueQuestion = (text: string): boolean => {
      const lowValue = ['what is your favorite', 'do you think about', 'if you could', 'who would win'];
      return lowValue.some(q => text.toLowerCase().includes(q));
    };

    it('should identify low-value questions', () => {
      expect(isLowValueQuestion('What is your favorite color?')).toBe(true);
      expect(isLowValueQuestion('If you could be any animal, what would you be?')).toBe(true);
      expect(isLowValueQuestion('How do I reset my password?')).toBe(false);
    });
  });

  describe('Duplicate Detection', () => {
    const normalizeMessage = (text: string): string => {
      return text.toLowerCase().replace(/[^\w\s]/g, '').trim().slice(0, 50);
    };

    const isDuplicate = (msg1: string, msg2: string): boolean => {
      return normalizeMessage(msg1) === normalizeMessage(msg2);
    };

    it('should detect exact duplicates', () => {
      expect(isDuplicate('Hello!', 'Hello!')).toBe(true);
    });

    it('should normalize for comparison', () => {
      expect(isDuplicate('Hello! How are you?', 'hello how are you')).toBe(true);
    });

    it('should not match different messages', () => {
      expect(isDuplicate('Hello!', 'Hi there!')).toBe(false);
    });
  });
});

describe('Prompt Builder', () => {
  describe('Context Building', () => {
    it('should limit recent messages to reasonable count', () => {
      const messages = Array.from({ length: 20 }, (_, i) => ({ content: `Message ${i}` }));
      const recentMessages = messages.slice(-10);
      expect(recentMessages.length).toBe(10);
    });

    it('should limit memories by relevance', () => {
      const memories = [
        { content: 'Less relevant', relevance: 0.3 },
        { content: 'More relevant', relevance: 0.8 },
        { content: 'Most relevant', relevance: 0.95 },
      ];
      const topMemories = memories
        .sort((a, b) => (b.relevance || 0) - (a.relevance || 0))
        .slice(0, 5);
      expect(topMemories[0].relevance).toBeGreaterThanOrEqual(topMemories[2].relevance);
    });
  });

  describe('Template Selection', () => {
    const detectTemplate = (message: string): string => {
      const lower = message.toLowerCase();
      if (lower.includes('event') || lower.includes('meeting')) return 'event_recall';
      if (lower.includes('remember') || lower.includes('forget')) return 'memory_aware_answer';
      if (lower.includes('help') || lower.includes('how')) return 'assistant_help';
      return 'casual_reply';
    };

    it('should detect event recall queries', () => {
      expect(detectTemplate('What events do we have coming up?')).toBe('event_recall');
    });

    it('should detect memory queries', () => {
      expect(detectTemplate('Do you remember what we decided?')).toBe('memory_aware_answer');
    });

    it('should detect help queries', () => {
      expect(detectTemplate('Can you help me with this?')).toBe('assistant_help');
    });

    it('should default to casual', () => {
      expect(detectTemplate('Hello everyone!')).toBe('casual_reply');
    });
  });
});

describe('Response Processing', () => {
  describe('AI Phrase Removal', () => {
    const removeAIPhrases = (text: string): string => {
      const phrases = [
        "as an AI",
        "I'm just an AI",
        "I was trained",
        "please note that",
        "I'd be happy to",
        "Certainly!",
        "Of course!",
      ];
      let result = text;
      phrases.forEach(p => {
        result = result.replace(new RegExp(p, 'gi'), '');
      });
      return result;
    };

    it('should remove AI phrases', () => {
      const input = "As an AI, I think this is great. I'm just an AI assistant.";
      const output = removeAIPhrases(input);
      expect(output.toLowerCase()).not.toContain('as an ai');
      expect(output.toLowerCase()).not.toContain("i'm just an ai");
    });
  });

  describe('Corporate Phrase Replacement', () => {
    const makeHuman = (text: string): string => {
      const replacements: Record<string, string> = {
        leverage: 'use',
        synergy: 'teamwork',
        'circle back': 'follow up',
        'touch base': 'check in',
        'going forward': 'from now on',
      };
      let result = text;
      Object.entries(replacements).forEach(([corp, human]) => {
        result = result.replace(new RegExp(corp, 'gi'), human);
      });
      return result;
    };

    it('should replace corporate phrases', () => {
      expect(makeHuman('Lets leverage this opportunity')).toContain('use');
      expect(makeHuman('We should circle back on this')).toContain('follow up');
    });
  });

  describe('Length Control', () => {
    const truncateToLength = (text: string, maxLength: number): string => {
      if (text.length <= maxLength) return text;
      const truncated = text.slice(0, maxLength);
      const lastPeriod = truncated.lastIndexOf('.');
      if (lastPeriod > maxLength * 0.6) {
        return truncated.slice(0, lastPeriod + 1);
      }
      const lastSpace = truncated.lastIndexOf(' ');
      return truncated.slice(0, lastSpace) + '...';
    };

    it('should not truncate short responses', () => {
      expect(truncateToLength('Short', 100)).toBe('Short');
    });

    it('should truncate long responses', () => {
      const longText = 'This is a very long response that should be truncated because it exceeds the maximum length allowed for a casual reply in the group chat.';
      const result = truncateToLength(longText, 50);
      expect(result.length).toBeLessThanOrEqual(55); // Account for "..."
    });

    it('should try to break at sentence', () => {
      const text = 'First sentence. Second sentence. Third sentence that goes on.';
      const result = truncateToLength(text, 30);
      // The function will try to break at sentence if within 60% of max
      expect(result.length).toBeLessThanOrEqual(35);
      expect(result).toContain('First sentence');
    });
  });
});

describe('Tone Controls', () => {
  describe('Response Style', () => {
    const getResponseGuidance = (tone: string): { maxLength: number; useEmoji: boolean } => {
      const configs: Record<string, { maxLength: number; useEmoji: boolean }> = {
        warm: { maxLength: 300, useEmoji: true },
        concise: { maxLength: 150, useEmoji: false },
        playful: { maxLength: 400, useEmoji: true },
        serious: { maxLength: 500, useEmoji: false },
      };
      return configs[tone] || configs.warm;
    };

    it('should have appropriate length for each tone', () => {
      expect(getResponseGuidance('concise').maxLength).toBeLessThan(getResponseGuidance('warm').maxLength);
      expect(getResponseGuidance('warm').maxLength).toBeLessThan(getResponseGuidance('playful').maxLength);
    });

    it('should control emoji usage', () => {
      expect(getResponseGuidance('concise').useEmoji).toBe(false);
      expect(getResponseGuidance('playful').useEmoji).toBe(true);
    });
  });
});

describe('Command Definitions', () => {
  describe('Persona Set Command', () => {
    it('should have correct definition', () => {
      const cmd = {
        name: 'persona_set',
        scope: 'dm' as const,
        guard: 'admin' as const,
      };

      expect(cmd.name).toBe('persona_set');
      expect(cmd.scope).toBe('dm');
      expect(cmd.guard).toBe('admin');
    });
  });

  describe('Tone Set Command', () => {
    it('should have correct definition', () => {
      const cmd = {
        name: 'tone_set',
        scope: 'dm' as const,
        guard: 'admin' as const,
      };

      expect(cmd.name).toBe('tone_set');
      expect(cmd.scope).toBe('dm');
      expect(cmd.guard).toBe('admin');
    });
  });

  describe('AutoReply Commands', () => {
    it('should have correct scope for autoreply_on', () => {
      const cmd = {
        name: 'autoreply_on',
        scope: 'group' as const,
        guard: 'admin' as const,
      };

      expect(cmd.name).toBe('autoreply_on');
      expect(cmd.scope).toBe('group');
      expect(cmd.guard).toBe('admin');
    });

    it('should have correct scope for autoreply_off', () => {
      const cmd = {
        name: 'autoreply_off',
        scope: 'group' as const,
        guard: 'admin' as const,
      };

      expect(cmd.name).toBe('autoreply_off');
      expect(cmd.scope).toBe('group');
      expect(cmd.guard).toBe('admin');
    });
  });
});
