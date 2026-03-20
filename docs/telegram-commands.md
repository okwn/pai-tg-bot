# Telegram Commands

Complete reference for all Pai Telegram commands.

## General Commands

### `/start`
Start interacting with Pai in private message.

**Scope:** DM only

### `/help [command]`
Show help for all commands or a specific command.

**Scope:** Global
**Usage:** `/help [command]`

### `/ping`
Check if Pai is responsive.

**Scope:** Global

### `/about`
Show information about Pai.

**Scope:** Global

### `/status`
Show current bot status and chat settings.

**Scope:** Global

---

## Memory Commands

### `/memory_add <text>`
Add a new memory to persistent storage.

**Scope:** Global
**Usage:** `/memory_add Pai is helpful for coding questions`

Memories are stored with:
- Content text
- Scope (global/chat/user)
- Importance level (1-5)
- Source (manual/event/auto_extracted)

### `/memory_list [scope]`
List memories for the current context.

**Scope:** Global
**Usage:** `/memory_list [global|chat|user]`

- Without scope: Shows memories for current chat (or user in DM)
- `global` (admin only): Shows global memories
- `chat`: Shows chat-specific memories
- `user`: Shows user-specific memories

### `/memory_search <query>`
Search memories using semantic similarity.

**Scope:** Global
**Usage:** `/memory_search python tips`

### `/memory_delete <id>`
Delete a memory by ID.

**Scope:** Global
**Usage:** `/memory_delete 123`

**Note:** Only admins can delete memories.

---

## Event Commands

### `/events_last [n]`
Show the last N events from the chat.

**Scope:** Group
**Usage:** `/events_last 5`

Shows events with:
- Title and type (decision, deadline, meeting, etc.)
- Status (resolved/pending)
- Event date and deadline
- Description

### `/events_search <query>`
Search events by keyword.

**Scope:** Group
**Usage:** `/events_search planning`

### `/events_resolve <id>`
Mark an event as resolved.

**Scope:** Group
**Usage:** `/events_resolve 42`

---

## Persona & Tone Commands

### `/persona_set <persona>`
Set the bot's persona.

**Scope:** DM only
**Usage:** `/persona_set sage`

Available personas:
| Persona | Description |
|---------|-------------|
| `pai` | Warm, casual, socially aware |
| `sage` | Thoughtful, wise, reflective |
| `buddy` | Friendly, playful, casual |
| `analyst` | Precise, analytical, thorough |

### `/tone_set <tone>`
Set the response tone.

**Scope:** DM only
**Usage:** `/tone_set playful`

Available tones:
| Tone | Description |
|------|-------------|
| `warm` | Friendly and empathetic |
| `concise` | Short, to-the-point |
| `playful` | Fun and light |
| `serious` | Formal and precise |

---

## Admin Commands (DM Only)

These commands must be used in a private message with the bot.

### `/admin_help [topic]`
Show admin command help by topic.

**Scope:** DM
**Usage:** `/admin_help provider`

Topics: `provider`, `persona`, `settings`, `memory`, `diagnostics`

### `/settings`
Show current chat and provider settings.

**Scope:** DM

### `/diagnostics`
Show provider and service diagnostics.

**Scope:** DM

### `/healthcheck`
Run detailed health check of all services.

**Scope:** DM

### `/selftest`
Run comprehensive self-test diagnostics.

**Scope:** DM

### `/provider_set <provider>`
Set the default LLM provider.

**Scope:** DM
**Usage:** `/provider_set groq`

Providers: `groq`, `openrouter`, `openai`, `anthropic`

### `/model_set <model>`
Set the model for the current provider.

**Scope:** DM
**Usage:** `/model_set llama-3.3-70b-versatile`

### `/apikey_set <provider> <key>`
Set an encrypted API key for a provider.

**Scope:** DM
**Usage:** `/apikey_set groq gsk_xxxxx`

The API key is encrypted with AES-256-GCM before storage.

### `/apikey_delete <provider>`
Remove an API key for a provider.

**Scope:** DM
**Usage:** `/apikey_delete openai`

### `/latency_mode <mode>`
Set the latency mode.

**Scope:** DM
**Usage:** `/latency_mode balanced`

| Mode | Timeout | Description |
|------|---------|-------------|
| `ultra` | 10s | Fastest, lower reasoning |
| `balanced` | 30s | Balanced speed/quality |
| `quality` | 120s | Deep reasoning |

### `/autoreply_on`
Enable auto-reply for the chat.

**Scope:** DM

### `/autoreply_off`
Disable auto-reply for the chat.

**Scope:** DM

---

## Command Aliases

| Command | Aliases |
|---------|---------|
| `/memory_list` | `/memories`, `/memlist` |
| `/events_last` | `/events`, `/lastevents` |
| `/autoreply_on` | `/autoon` |
| `/autoreply_off` | `/autooff` |

---

## Guard Types

| Guard | Description |
|-------|-------------|
| `none` | Public commands, anyone can use |
| `admin` | Requires chat admin or global admin |
| `dm_only` | Only works in private messages |

## Scope Types

| Scope | Description |
|-------|-------------|
| `global` | Works in all chats |
| `group` | Only in group chats |
| `dm` | Only in private messages |
