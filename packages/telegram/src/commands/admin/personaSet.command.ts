/**
 * Persona Set Command
 * /persona_set <name> - Change Pai's persona
 */

import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from '../command.types.js';
import {
  setPersona,
  getAvailablePersonas,
  getCurrentPersona,
  type PersonaName,
} from '@pai/core/src/services/persona.service.js';

export const personaSetCommandDefinition: CommandDefinition = {
  name: 'persona_set',
  description: 'Set Pai\'s persona (DM only)',
  usage: '/persona_set <name>\nNames: pai, sage, buddy, analyst',
  scope: 'dm',
  guard: 'admin',
  aliases: ['persona_set', 'setpersona'],
};

const VALID_PERSONAS: PersonaName[] = ['pai', 'sage', 'buddy', 'analyst'];

export async function handlePersonaSet(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim().toLowerCase() as PersonaName;

  if (!args) {
    const current = getCurrentPersona();
    const available = getAvailablePersonas();
    const list = available
      .map(p => `  • ${p.name} - ${p.description}${p.name === current.name ? ' (current)' : ''}`)
      .join('\n');

    return {
      success: false,
      response: `Current persona: *${current.displayName}*\n\nAvailable personas:\n${list}\n\nUsage: /persona_set <name>`,
    };
  }

  if (!VALID_PERSONAS.includes(args)) {
    return {
      success: false,
      response: `Invalid persona: *${args}*\n\nAvailable: ${VALID_PERSONAS.join(', ')}`,
    };
  }

  try {
    setPersona(args);
    const persona = getCurrentPersona(args);

    return {
      success: true,
      response: `Persona set to *${persona.displayName}*\n\n${persona.description}`,
    };
  } catch (error) {
    return {
      success: false,
      response: 'Failed to set persona. Please try again.',
    };
  }
}

export const personaSetCommand: Command = {
  ...personaSetCommandDefinition,
  handler: handlePersonaSet,
};
