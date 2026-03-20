/**
 * Encryption helper for secure API key storage
 * Uses AES-GCM for authenticated encryption
 */

import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 16;
const AUTH_TAG_LENGTH = 16;
const SALT_LENGTH = 32;
const KEY_LENGTH = 32;

// Environment variable for encryption key
const ENCRYPTION_KEY_ENV = 'PAI_ENCRYPTION_KEY';

/**
 * Get or derive the encryption key from environment
 * If PAI_ENCRYPTION_KEY is not set, key derivation is not possible - throws error
 */
function getEncryptionKey(): Buffer {
  const envKey = process.env[ENCRYPTION_KEY_ENV];
  if (!envKey) {
    throw new Error(`Encryption key not configured. Set ${ENCRYPTION_KEY_ENV} environment variable.`);
  }

  // If the key is exactly 32 bytes hex, use it directly
  if (/^[a-fA-F0-9]{64}$/.test(envKey)) {
    return Buffer.from(envKey, 'hex');
  }

  // Otherwise derive a key using scrypt
  const salt = Buffer.alloc(SALT_LENGTH, envKey.slice(0, 32));
  return scryptSync(envKey, salt, KEY_LENGTH);
}

/**
 * Get or generate a random encryption key (for initial setup)
 */
export function generateEncryptionKey(): string {
  return randomBytes(32).toString('hex');
}

/**
 * Encrypt a plaintext string
 * Returns base64-encoded string containing IV + authTag + ciphertext
 */
export function encrypt(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);

  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, 'utf8'),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  // Combine IV + authTag + ciphertext and encode as base64
  const combined = Buffer.concat([iv, authTag, encrypted]);
  return combined.toString('base64');
}

/**
 * Decrypt an encrypted string
 * Expects base64-encoded string containing IV + authTag + ciphertext
 */
export function decrypt(encryptedData: string): string {
  const key = getEncryptionKey();
  const combined = Buffer.from(encryptedData, 'base64');

  // Extract components
  const iv = combined.subarray(0, IV_LENGTH);
  const authTag = combined.subarray(IV_LENGTH, IV_LENGTH + AUTH_TAG_LENGTH);
  const ciphertext = combined.subarray(IV_LENGTH + AUTH_TAG_LENGTH);

  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);

  return decrypted.toString('utf8');
}

/**
 * Sanitize a string for logging (mask sensitive data)
 * Replaces anything that looks like an API key with masked version
 */
export function sanitizeForLogging(str: string): string {
  if (!str) return str;

  // Mask potential API keys - match sk- prefix followed by 20+ alphanumeric chars
  // or gsk_ prefix, or sk-ant- prefix, etc.
  return str.replace(/(?:sk-|sk-ant-|gsk_|oc)([a-zA-Z0-9]{20,80})|([a-zA-Z0-9]{20,80})/g, (match, p1, p2) => {
    const keyPart = p1 || p2;
    // Don't mask if it looks like a common word
    const commonWords = ['true', 'false', 'null', 'undefined'];
    if (commonWords.includes(keyPart?.toLowerCase() || '')) return match;
    if (keyPart) {
      return `${match.slice(0, 4)}...${match.slice(-4)}`;
    }
    return match;
  });
}

/**
 * Check if a string looks like an API key
 */
export function looksLikeApiKey(str: string): boolean {
  if (!str) return false;
  // Common API key patterns (allowing underscores in body for flexibility)
  const patterns = [
    /^sk-[a-zA-Z0-9_]{20,}$/, // OpenAI
    /^sk-ant-[a-zA-Z0-9_]{20,}$/, // Anthropic
    /^gsk_[a-zA-Z0-9_]{20,}$/, // Groq
    /^sk-or-[a-zA-Z0-9_]{20,}$/, // OpenRouter
  ];
  return patterns.some(p => p.test(str));
}

/**
 * Safely stringify an object for logging, sanitizing any API keys
 */
export function sanitizeObject<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      sanitized[key] = sanitizeForLogging(value);
    } else if (typeof value === 'object' && value !== null) {
      sanitized[key] = sanitizeObject(value as Record<string, unknown>);
    } else {
      sanitized[key] = value;
    }
  }
  return sanitized;
}
