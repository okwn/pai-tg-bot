import {
  shouldRespond,
  wasBotMentioned,
  isReplyToBot,
  isCommandMessage,
  isDirectCommand,
  extractCommand,
  isGroupChat,
  isPrivateChat,
} from '../utils/shouldRespond.js';

describe('shouldRespond', () => {
  it('should return false in group when not mentioned, not replied, no auto-reply', () => {
    const result = shouldRespond({
      botUsername: 'paibot',
      isGroup: true,
      isAutoReplyEnabled: false,
      isMentioned: false,
      isRepliedTo: false,
      isCommand: false,
    });

    expect(result).toBe(false);
  });

  it('should return true in group when mentioned', () => {
    const result = shouldRespond({
      botUsername: 'paibot',
      isGroup: true,
      isAutoReplyEnabled: false,
      isMentioned: true,
      isRepliedTo: false,
      isCommand: false,
    });

    expect(result).toBe(true);
  });

  it('should return true in group when replied to', () => {
    const result = shouldRespond({
      botUsername: 'paibot',
      isGroup: true,
      isAutoReplyEnabled: false,
      isMentioned: false,
      isRepliedTo: true,
      isCommand: false,
    });

    expect(result).toBe(true);
  });

  it('should return true in group when command', () => {
    const result = shouldRespond({
      botUsername: 'paibot',
      isGroup: true,
      isAutoReplyEnabled: false,
      isMentioned: false,
      isRepliedTo: false,
      isCommand: true,
    });

    expect(result).toBe(true);
  });

  it('should return true in group when auto-reply enabled', () => {
    const result = shouldRespond({
      botUsername: 'paibot',
      isGroup: true,
      isAutoReplyEnabled: true,
      isMentioned: false,
      isRepliedTo: false,
      isCommand: false,
    });

    expect(result).toBe(true);
  });

  it('should return true in DM when auto-reply enabled', () => {
    const result = shouldRespond({
      botUsername: 'paibot',
      isGroup: false,
      isAutoReplyEnabled: true,
      isMentioned: false,
      isRepliedTo: false,
      isCommand: false,
    });

    expect(result).toBe(true);
  });

  it('should return true in DM for commands', () => {
    const result = shouldRespond({
      botUsername: 'paibot',
      isGroup: false,
      isAutoReplyEnabled: false,
      isMentioned: false,
      isRepliedTo: false,
      isCommand: true,
    });

    expect(result).toBe(true);
  });
});

describe('wasBotMentioned', () => {
  it('should return true when bot is mentioned with @', () => {
    expect(wasBotMentioned('Hello @paibot how are you?', 'paibot')).toBe(true);
  });

  it('should return true for mention at end of message', () => {
    expect(wasBotMentioned('Hello @paibot', 'paibot')).toBe(true);
  });

  it('should return false when bot is not mentioned', () => {
    expect(wasBotMentioned('Hello everyone!', 'paibot')).toBe(false);
  });

  it('should return false for undefined text', () => {
    expect(wasBotMentioned(undefined, 'paibot')).toBe(false);
  });

  it('should return false for mention with different bot', () => {
    expect(wasBotMentioned('Hello @otherbot', 'paibot')).toBe(false);
  });
});

describe('isCommandMessage', () => {
  it('should return true for message starting with /', () => {
    expect(isCommandMessage('/start')).toBe(true);
  });

  it('should return true for /command with args', () => {
    expect(isCommandMessage('/start arg1 arg2')).toBe(true);
  });

  it('should return false for regular text', () => {
    expect(isCommandMessage('Hello world')).toBe(false);
  });

  it('should return false for undefined', () => {
    expect(isCommandMessage(undefined)).toBe(false);
  });

  it('should return false for empty string', () => {
    expect(isCommandMessage('')).toBe(false);
  });
});

describe('isDirectCommand', () => {
  it('should return true for /command@botname', () => {
    expect(isDirectCommand('/start@paibot', 'paibot')).toBe(true);
  });

  it('should return false for /command without botname', () => {
    expect(isDirectCommand('/start', 'paibot')).toBe(false);
  });

  it('should return false for mention of different bot', () => {
    expect(isDirectCommand('/start@otherbot', 'paibot')).toBe(false);
  });
});

describe('extractCommand', () => {
  it('should extract command name from /command', () => {
    expect(extractCommand('/start')).toBe('start');
  });

  it('should extract command from /command@botname', () => {
    expect(extractCommand('/start@paibot')).toBe('start');
  });

  it('should extract command with args', () => {
    expect(extractCommand('/status @user')).toBe('status');
  });

  it('should return null for regular text', () => {
    expect(extractCommand('Hello world')).toBeNull();
  });

  it('should return null for undefined', () => {
    expect(extractCommand(undefined)).toBeNull();
  });
});
