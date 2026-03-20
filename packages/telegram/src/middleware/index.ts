export { rateLimiter, commandCooldown } from './rateLimiter.js';
export { adminGuard, isUserAdmin } from './adminGuard.js';
export { dmOnly } from './dmOnly.js';
export { antiSpam } from './antiSpam.js';
export { groupAware } from './groupAware.js';

/**
 * Create the full middleware chain for the bot
 */
export function createMiddlewareChain() {
  return [
    // Group-aware middleware loads chat settings first
    groupAware(),
    // Anti-spam catches excessive message frequency
    antiSpam(),
    // Rate limiter handles message rate limits
    rateLimiter(),
  ];
}
