/**
 * Tone Set Command
 * /tone_set <warm|concise|playful|serious> - Change Pai's tone
 */

import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import {
  setTone,
  getAvailableTones,
  getCurrentToneConfig,
  type ToneType,
} from '@pai/core/src/services/persona.service.js';

export const toneSetCommandDefinition: CommandDefinition = {
  name: 'tone_set',
  description: 'Set Pai\'s tone (DM only)',
  usage: '/tone_set <warm|concise|playful|serious>',
  scope: 'dm',
  guard: 'admin',
  aliases: ['tone_set', 'settone'],
};

const VALID_TONES: ToneType[] = ['warm', 'concise', 'playful', 'serious'];

const TONE_DESCRIPTIONS: Record<ToneType, string> = {
  warm: 'Friendly, approachable, casual',
  concise: 'Brief, direct, no fluff',
  playful: 'Fun, light, uses humor',
  serious: 'Thoughtful, precise, thorough',
};

export async function handleToneSet(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim().toLowerCase() as ToneType;

  if (!args) {
    const current = getCurrentToneConfig();
    const tones = VALID_TONES
      .map(t => `  • ${t} - ${TONE_DESCRIPTIONS[t]}${t === current.type ? ' (current)' : ''}`)
      .join('\n');

    return {
      success: false,
      response: `Current tone: *${current.type}*\n\nAvailable tones:\n${tones}\n\nUsage: /tone_set <tone>`,
    };
  }

  if (!VALID_TONES.includes(args)) {
    return {
      success: false,
      response: `Invalid tone: *${args}*\n\nAvailable: ${VALID_TONES.join(', ')}`,
    };
  }

  try {
    setTone(args);
    const toneConfig = getCurrentToneConfig();

    return {
      success: true,
      response: `Tone set to *${args}*\n\n${TONE_DESCRIPTIONS[args]}\nMax reply length: ${toneConfig.maxReplyLength} chars`,
    };
  } catch (error) {
    return {
      success: false,
      response: 'Failed to set tone. Please try again.',
    };
  }
}

export const toneSetCommand: Command = {
  ...toneSetCommandDefinition,
  handler: handleToneSet,
};
