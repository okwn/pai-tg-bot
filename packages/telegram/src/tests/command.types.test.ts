import { isCommandAllowed, hasRequiredGuard } from '../commands/command.types.js';

describe('isCommandAllowed', () => {
  it('should allow global commands in any context', () => {
    const command = { scope: 'global' as const, guard: 'none' as const, name: 'test' };

    expect(isCommandAllowed(command, true, false)).toBe(true);
    expect(isCommandAllowed(command, false, true)).toBe(true);
  });

  it('should allow group commands only in groups', () => {
    const command = { scope: 'group' as const, guard: 'none' as const, name: 'test' };

    expect(isCommandAllowed(command, true, false)).toBe(true);
    expect(isCommandAllowed(command, false, false)).toBe(false);
  });

  it('should allow dm commands only in DMs', () => {
    const command = { scope: 'dm' as const, guard: 'none' as const, name: 'test' };

    expect(isCommandAllowed(command, false, true)).toBe(true);
    expect(isCommandAllowed(command, true, false)).toBe(false);
  });
});

describe('hasRequiredGuard', () => {
  it('should allow access for no guard', () => {
    const command = { name: 'test', description: '', scope: 'global' as const, guard: 'none' as const };
    const context = { chatId: 1, userId: 1, isGroup: false, isAdmin: false, isGlobalAdmin: false };

    expect(hasRequiredGuard(command, context)).toEqual({ allowed: true });
  });

  it('should deny access for admin guard when not admin', () => {
    const command = { name: 'test', description: '', scope: 'global' as const, guard: 'admin' as const };
    const context = { chatId: 1, userId: 1, isGroup: false, isAdmin: false, isGlobalAdmin: false };

    expect(hasRequiredGuard(command, context)).toEqual({
      allowed: false,
      reason: 'Admin access required',
    });
  });

  it('should allow access for admin guard when chat admin', () => {
    const command = { name: 'test', description: '', scope: 'global' as const, guard: 'admin' as const };
    const context = { chatId: 1, userId: 1, isGroup: true, isAdmin: true, isGlobalAdmin: false };

    expect(hasRequiredGuard(command, context)).toEqual({ allowed: true });
  });

  it('should allow access for admin guard when global admin', () => {
    const command = { name: 'test', description: '', scope: 'global' as const, guard: 'admin' as const };
    const context = { chatId: 1, userId: 1, isGroup: false, isAdmin: false, isGlobalAdmin: true };

    expect(hasRequiredGuard(command, context)).toEqual({ allowed: true });
  });

  it('should deny access for dm_only guard in groups', () => {
    const command = { name: 'test', description: '', scope: 'dm' as const, guard: 'dm_only' as const };
    const context = { chatId: 1, userId: 1, isGroup: true, isAdmin: false, isGlobalAdmin: false };

    expect(hasRequiredGuard(command, context)).toEqual({
      allowed: false,
      reason: 'This command is only available in DM',
    });
  });

  it('should allow access for dm_only guard in DMs', () => {
    const command = { name: 'test', description: '', scope: 'dm' as const, guard: 'dm_only' as const };
    const context = { chatId: 1, userId: 1, isGroup: false, isAdmin: false, isGlobalAdmin: false };

    expect(hasRequiredGuard(command, context)).toEqual({ allowed: true });
  });
});
