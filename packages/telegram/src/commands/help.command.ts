import { Context } from 'grammy';
import type { Command, CommandContext, CommandResult, CommandDefinition } from './command.types.js';
import { getCommandRegistry } from './registry.js';

export const helpCommandDefinition: CommandDefinition = {
  name: 'help',
  description: 'Show help and available commands',
  usage: '/help [command]',
  scope: 'global',
  guard: 'none',
};

export async function handleHelp(ctx: Context, _context: CommandContext): Promise<CommandResult> {
  const args = ctx.match?.input?.trim() || '';
  const registry = getCommandRegistry();

  // If specific command requested
  if (args) {
    const commandName = args.replace(/^\//, '').split(' ')[0].toLowerCase();
    const command = registry.getCommand(commandName);

    if (!command) {
      return {
        success: false,
        response: `Unknown command: /${commandName}`,
      };
    }

    if (command.hidden) {
      return {
        success: false,
        response: `Command /${command.name} is not documented.`,
      };
    }

    let helpText = `📚 /${command.name}\n\n${command.description}`;

    if (command.usage) {
      helpText += `\n\nUsage: ${command.usage}`;
    }

    if (command.aliases && command.aliases.length > 0) {
      helpText += `\n\nAliases: ${command.aliases.map(a => `/${a}`).join(', ')}`;
    }

    return {
      success: true,
      response: helpText,
      replyTo: ctx.message?.message_id,
    };
  }

  // Show all commands
  const commands = registry.getAllCommands();
  const visibleCommands = commands.filter(cmd => !cmd.hidden);

  let helpText = `📚 *Available Commands*\n\n`;

  // Group commands by scope
  const globalCmds = visibleCommands.filter(c => c.scope === 'global');
  const groupCmds = visibleCommands.filter(c => c.scope === 'group');
  const dmCmds = visibleCommands.filter(c => c.scope === 'dm');
  const adminCmds = visibleCommands.filter(c => c.guard === 'admin');

  if (globalCmds.length > 0) {
    helpText += `*General:*\n`;
    for (const cmd of globalCmds) {
      helpText += `  /${cmd.name} - ${cmd.description}\n`;
    }
    helpText += `\n`;
  }

  if (groupCmds.length > 0) {
    helpText += `*Group:*\n`;
    for (const cmd of groupCmds) {
      helpText += `  /${cmd.name} - ${cmd.description}\n`;
    }
    helpText += `\n`;
  }

  if (dmCmds.length > 0) {
    helpText += `*DM Only:*\n`;
    for (const cmd of dmCmds) {
      helpText += `  /${cmd.name} - ${cmd.description}\n`;
    }
    helpText += `\n`;
  }

  if (adminCmds.length > 0) {
    helpText += `*Admin:*\n`;
    for (const cmd of adminCmds) {
      helpText += `  /${cmd.name} - ${cmd.description}\n`;
    }
  }

  helpText += `\n_Prefix a command with @botname to use in groups_`;

  return {
    success: true,
    response: helpText,
    replyTo: ctx.message?.message_id,
  };
}

export const helpCommand: Command = {
  ...helpCommandDefinition,
  handler: handleHelp,
};
