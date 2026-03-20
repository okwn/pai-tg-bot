import { AnthropicProvider } from './anthropic.js';
import { OpenAIProvider } from './openai.js';
import { getProviderRegistry } from './index.js';

export function registerProviders(): void {
  const registry = getProviderRegistry();
  registry.register('anthropic', new AnthropicProvider());
  registry.register('openai', new OpenAIProvider());
}
