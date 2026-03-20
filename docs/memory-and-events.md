# Memory & Events

Pai can remember important information and track events in your chats.

## Memories

### What Are Memories?

Memories are persistent pieces of information that Pai stores and retrieves contextually. They help Pai provide personalized, informed responses based on past conversations.

### Memory Scopes

| Scope | Description | Access |
|-------|-------------|--------|
| `global` | Available across all chats | Admin only |
| `chat` | Specific to a group chat | Chat members |
| `user` | Specific to a user | User only |

### Adding Memories

```bash
# Add a global memory (admin)
/memory_add Pai should respond to coding questions with code examples

# Add a chat memory
/memory_add Our team standup is at 10am UTC every Monday

# Add a user memory
/memory_add User prefers concise responses
```

### Listing Memories

```bash
# List chat memories (default)
/memory_list

# List global memories (admin)
/memory_list global

# List your user memories
/memory_list user
```

### Searching Memories

Memories are stored with vector embeddings, enabling semantic search:

```bash
/memory_search python best practices
/memory_search team meeting schedule
```

### Deleting Memories

```bash
/memory_delete 123
```

### Memory Importance

Memories can have importance levels 1-5:
- 1: Minor, easily forgettable
- 3: Normal importance
- 5: Critical, always remember

```bash
/memory_add This project uses TypeScript importance:5
```

### Automatic Memory Extraction

Pai can automatically extract memories from conversations when:
- A decision is made
- Important information is shared
- User preferences are expressed

## Events

### What Are Events?

Events track important items that need attention:
- **Decisions** - Choices made by the group
- **Deadlines** - Time-bound tasks
- **Meetings** - Scheduled gatherings
- **Announcements** - Important broadcasts
- **Action Items** - Tasks with owners
- **Questions** - Open questions

### Event Types

| Type | Emoji | Description |
|------|-------|-------------|
| decision | ✅ | Group decisions |
| deadline | ⏰ | Time-bound tasks |
| meeting | 📅 | Scheduled meetings |
| announcement | 📢 | Important announcements |
| action_item | 📋 | Tasks needing action |
| question | ❓ | Open questions |
| other | 📌 | Miscellaneous |

### Viewing Events

```bash
# View last 5 events
/events_last

# View last 10 events
/events_last 10
```

Events display:
- Title and type
- Status (resolved/pending)
- Event date and deadline
- Description

### Resolving Events

Mark events as resolved when completed:

```bash
/events_resolve 42
```

### Event Auto-Extraction

Pai automatically extracts events from messages when:
- "We decided to..." or "Let's..." is detected
- Dates or deadlines are mentioned
- Meeting scheduling language is used

## Best Practices

### For Memories

1. **Be concise** - Short, factual statements work best
2. **Include context** - "Python" vs "Use Python for ML tasks"
3. **Set importance** - Mark truly important items higher
4. **Review periodically** - Use `/memory_list` to review

### For Events

1. **Be specific** - Include date/time for deadlines
2. **Add descriptions** - Explain context for future reference
3. **Resolve promptly** - Mark done when events complete
4. **Track decisions** - Key decisions prevent "forgetting"

## Technical Details

### Storage

Memories are stored in PostgreSQL with pgvector embeddings:
- Full-text content stored directly
- Semantic embedding for similarity search
- Automatic deduplication

### Embedding Generation

When a memory is added:
1. Text is normalized (lowercase, trimmed)
2. Embedding is queued for generation
3. Memory is searchable immediately
4. Embedding updates asynchronously

### Search Algorithm

1. Query is converted to embedding
2. Top-K similar memories retrieved
3. Results ranked by similarity score
4. Configurable similarity threshold

## Example Use Cases

### Team Knowledge Base
```
/memory_add Sprint retrospective is every other Friday
/memory_add Code reviews require 2 approvals
/memory_add We use conventional commits
```

### Project Tracking
```
/memory_add v2.0 release planned for March 15
/memory_add API documentation is at api.example.com
/memory_add Contact: Sarah for deployment issues
```

### Meeting Management
```
/events_last 10  # View upcoming meetings
/events_resolve 42  # Mark standup completed
```

## Commands Reference

| Command | Description |
|---------|-------------|
| `/memory_add <text>` | Add a memory |
| `/memory_list [scope]` | List memories |
| `/memory_search <query>` | Search memories |
| `/memory_delete <id>` | Delete memory |
| `/events_last [n]` | View recent events |
| `/events_search <query>` | Search events |
| `/events_resolve <id>` | Mark event resolved |
