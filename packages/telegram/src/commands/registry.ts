import type { Command, CommandDefinition, CommandHandler, CommandContext, CommandResult } from './command.types.js';
import { Context } from 'grammy';

// Import all commands
import { startCommand } from './start.command.js';
import { helpCommand } from './help.command.js';
import { pingCommand } from './ping.command.js';
import { aboutCommand } from './about.command.js';
import { statusCommand } from './status.command.js';
import { setAutoReplyCommand } from './admin/setautoreply.command.js';
import { setProviderCommand } from './admin/setprovider.command.js';
import { addAdminCommand } from './admin/addadmin.command.js';
import { resetRateCommand } from './admin/resetrate.command.js';
import { memoryAddCommand } from './memory/memoryAdd.command.js';
import { memoryListCommand } from './memory/memoryList.command.js';
import { memoryDeleteCommand } from './memory/memoryDelete.command.js';
import { memorySearchCommand } from './memory/memorySearch.command.js';
import { eventsLastCommand } from './events/eventsLast.command.js';
import { eventsSearchCommand } from './events/eventsSearch.command.js';
import { eventsResolveCommand } from './events/eventsResolve.command.js';
// Provider management commands
import { providerSetCommand } from './admin/providerSet.command.js';
import { modelSetCommand } from './admin/modelSet.command.js';
import { apikeySetCommand } from './admin/apikeySet.command.js';
import { apikeyDeleteCommand } from './admin/apikeyDelete.command.js';
import { providerStatusCommand } from './admin/providerStatus.command.js';
import { latencyModeCommand } from './admin/latencyMode.command.js';
// Persona and tone commands
import { personaSetCommand } from './admin/personaSet.command.js';
import { toneSetCommand } from './admin/toneSet.command.js';
import { autoreplyOnCommand } from './admin/autoreplyOn.command.js';
import { autoreplyOffCommand } from './admin/autoreplyOff.command.js';
import { adminHelpCommand } from './admin/adminHelp.command.js';
import { settingsCommand } from './admin/settings.command.js';
import { diagnosticsCommand } from './admin/diagnostics.command.js';
import { healthcheckCommand } from './admin/healthcheck.command.js';
import { selfTestCommand } from './admin/selfTest.command.js';

class CommandRegistry {
  private commands: Map<string, Command> = new Map();
  private aliases: Map<string, string> = new Map(); // alias -> command name

  constructor() {
    this.registerBuiltInCommands();
  }

  private registerBuiltInCommands(): void {
    const builtInCommands: Command[] = [
      startCommand,
      helpCommand,
      pingCommand,
      aboutCommand,
      statusCommand,
      setAutoReplyCommand,
      setProviderCommand,
      addAdminCommand,
      resetRateCommand,
      memoryAddCommand,
      memoryListCommand,
      memoryDeleteCommand,
      memorySearchCommand,
      eventsLastCommand,
      eventsSearchCommand,
      eventsResolveCommand,
      providerSetCommand,
      modelSetCommand,
      apikeySetCommand,
      apikeyDeleteCommand,
      providerStatusCommand,
      latencyModeCommand,
      personaSetCommand,
      toneSetCommand,
      autoreplyOnCommand,
      autoreplyOffCommand,
      adminHelpCommand,
      settingsCommand,
      diagnosticsCommand,
      healthcheckCommand,
      selfTestCommand,
    ];

    for (const command of builtInCommands) {
      this.register(command);
    }
  }

  /**
   * Register a new command
   */
  register(command: Command): void {
    // Register main command
    this.commands.set(command.name.toLowerCase(), command);

    // Register aliases
    if (command.aliases) {
      for (const alias of command.aliases) {
        this.aliases.set(alias.toLowerCase(), command.name.toLowerCase());
      }
    }

    // Also register with leading slash for convenience
    this.aliases.set(`/${command.name.toLowerCase()}`, command.name.toLowerCase());
  }

  /**
   * Get a command by name or alias
   */
  getCommand(name: string): Command | undefined {
    const normalized = name.toLowerCase().replace(/^\//, '');
    const resolved = this.aliases.get(normalized) || normalized;
    return this.commands.get(resolved);
  }

  /**
   * Get all registered commands
   */
  getAllCommands(): Command[] {
    return Array.from(this.commands.values());
  }

  /**
   * Get commands filtered by scope
   */
  getCommandsByScope(scope: 'global' | 'group' | 'dm'): Command[] {
    return this.getAllCommands().filter(cmd => cmd.scope === scope);
  }

  /**
   * Get admin commands
   */
  getAdminCommands(): Command[] {
    return this.getAllCommands().filter(cmd => cmd.guard === 'admin');
  }

  /**
   * Check if a command exists
   */
  hasCommand(name: string): boolean {
    return this.getCommand(name) !== undefined;
  }

  /**
   * Unregister a command
   */
  unregister(name: string): boolean {
    const command = this.getCommand(name);
    if (!command) return false;

    this.commands.delete(command.name);

    // Remove aliases
    if (command.aliases) {
      for (const alias of command.aliases) {
        this.aliases.delete(alias.toLowerCase());
        this.aliases.delete(`/${alias.toLowerCase()}`);
      }
    }

    return true;
  }

  /**
   * Get command names for Telegram bot command list
   */
  getTelegramCommands(): Array<{ command: string; description: string }> {
    return this.getAllCommands()
      .filter(cmd => !cmd.hidden)
      .map(cmd => ({
        command: cmd.name,
        description: cmd.description,
      }));
  }
}

// Global registry
let registry: CommandRegistry | null = null;

export function getCommandRegistry(): CommandRegistry {
  if (!registry) {
    registry = new CommandRegistry();
  }
  return registry;
}

/**
 * Execute a command by name
 */
export async function executeCommand(
  ctx: Context,
  commandName: string,
  context: CommandContext
): Promise<CommandResult> {
  const registry = getCommandRegistry();
  const command = registry.getCommand(commandName);

  if (!command) {
    return {
      success: false,
      response: `Unknown command: /${commandName}`,
    };
  }

  try {
    return await command.handler.execute(ctx, context);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return {
      success: false,
      response: `Error executing command: ${errorMessage}`,
      error: errorMessage,
    };
  }
}
