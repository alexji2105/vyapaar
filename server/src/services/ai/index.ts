import { config } from '../../config.js';
import { demoProvider } from './demoProvider.js';
import { openAICompatProvider } from './openaiProvider.js';
import type { AIProvider } from './types.js';

export * from './types.js';
export { generateFollowupMessages } from './openaiProvider.js';

/**
 * Provider selection: a real OpenAI-compatible API when a key is configured,
 * otherwise the deterministic demo provider. Swap/extend providers here —
 * the rest of the code only depends on the AIProvider interface.
 */
export function getProvider(): AIProvider {
  if (config.ai.apiKey) return openAICompatProvider;
  return demoProvider;
}

export function providerLabel(): string {
  const p = getProvider();
  return p === demoProvider ? 'Demo AI (deterministic — set AI_API_KEY for a live model)' : p.name;
}
