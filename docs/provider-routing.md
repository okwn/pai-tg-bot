# Provider Routing

Pai supports multiple LLM providers with automatic fallback and latency-aware routing.

## Supported Providers

### Groq
- **Website:** console.groq.com
- **Free Tier:** Yes (rate limited)
- **Speed:** Fastest
- **Models:** Llama-3.3-70B, Mixtral-8x7B, Gemma-2

### OpenRouter
- **Website:** openrouter.ai
- **Free Tier:** Some models
- **Speed:** Variable
- **Models:** Anthropic, OpenAI, Google, Meta, and more

### OpenAI
- **Website:** openai.com
- **Free Tier:** No
- **Speed:** Medium
- **Models:** GPT-4o, GPT-4-turbo, GPT-3.5

### Anthropic
- **Website:** anthropic.com
- **Free Tier:** No
- **Speed:** Medium
- **Models:** Claude Sonnet, Claude Haiku

## Configuration

### Setting API Keys

```bash
# In DM with the bot
/apikey_set groq gsk_xxxxx
/apikey_set openrouter or_xxxxx
/apikey_set openai sk-xxxxx
/apikey_set anthropic sk-ant-xxxxx
```

API keys are encrypted with AES-256-GCM before storage.

### Setting Default Provider

```bash
/provider_set groq
```

### Setting Model

```bash
/model_set llama-3.3-70b-versatile
```

## Fallback Logic

When the primary provider fails, Pai automatically tries fallback providers:

```
Request → Primary Provider
              │
              ▼ (failure)
         Circuit Breaker
              │
              ▼ (open)
         Fallback Provider
              │
              ▼ (failure)
         Fallback Provider 2
              │
              ▼ (all failed)
         Fallback Response
```

### Configuring Fallbacks

Default fallback chain:
1. Groq → OpenRouter
2. OpenAI → OpenRouter
3. Anthropic → OpenRouter

## Latency Modes

### Ultra (10s timeout)
- Maximum speed
- Lower reasoning depth
- Best for: Quick questions, casual chat

### Balanced (30s timeout)
- Default mode
- Good balance of speed and quality
- Best for: Most use cases

### Quality (120s timeout)
- Deep reasoning
- Slower responses
- Best for: Complex analysis, detailed answers

## Circuit Breaker

The circuit breaker prevents cascading failures:

| State | Behavior |
|-------|----------|
| Closed | Normal operation, requests go through |
| Open | Fail fast, use fallback immediately |
| Half-Open | Allow one test request through |

### Thresholds
- **Open after:** 5 consecutive failures
- **Stay open:** 30 seconds
- **Close after:** 3 consecutive successes

### Monitoring

View circuit breaker status:

```bash
/diagnostics
```

## Cost Optimization

### Groq (Recommended)
- Free tier available
- Fast responses
- Best for: Development, testing, casual use

### OpenRouter
- Pay-per-use
- Access to many models
- Best for: Production with diverse model needs

### OpenAI/Anthropic
- Standard pricing
- Reliable quality
- Best for: Production requiring specific models

## Provider Selection

Choose a provider based on:

| Need | Recommended Provider |
|------|---------------------|
| Free/Fast | Groq |
| Multiple models | OpenRouter |
| Claude models | Anthropic |
| GPT models | OpenAI |
| Balance | Groq → OpenRouter fallback |

## Rate Limits

| Provider | Rate Limit |
|----------|------------|
| Groq | 30 requests/minute (free) |
| OpenRouter | Varies by model |
| OpenAI | Varies by plan |
| Anthropic | Varies by plan |

## Troubleshooting

### "Provider not configured"
Run `/apikey_set <provider> <key>` to configure an API key.

### "All providers failed"
1. Check circuit breaker status with `/diagnostics`
2. Verify API keys are valid
3. Check provider status at their websites
4. Try a different provider

### High Latency
1. Switch to `ultra` latency mode
2. Use Groq (fastest)
3. Check network connectivity

## Environment Variables

| Variable | Description |
|----------|-------------|
| `GROQ_API_KEY` | Groq API key |
| `OPENROUTER_API_KEY` | OpenRouter API key |
| `OPENAI_API_KEY` | OpenAI API key |
| `ANTHROPIC_API_KEY` | Anthropic API key |
| `LLM_PROVIDER` | Default provider |
| `LATENCY_MODE` | Default latency mode |
