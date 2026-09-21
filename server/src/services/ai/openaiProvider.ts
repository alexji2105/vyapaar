import { config } from '../../config.js';
import { FOLLOWUP_SYSTEM_PROMPT, LEAD_ANALYSIS_SYSTEM_PROMPT, leadAnalysisUserPrompt } from './prompt.js';
import { demoProvider } from './demoProvider.js';
import type { AIProvider, FollowupMessages, LeadAnalysis, LeadInput } from './types.js';

/**
 * Provider for any OpenAI-compatible chat-completions API
 * (OpenAI, Groq, OpenRouter, vLLM, Ollama's OpenAI shim, ...).
 * The key/model/URL all come from environment variables — never hardcoded.
 */

interface ChatMessage {
  role: 'system' | 'user';
  content: string;
}

async function chatJSON(messages: ChatMessage[]): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.ai.timeoutMs);
  try {
    const res = await fetch(`${config.ai.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.ai.apiKey}`,
      },
      body: JSON.stringify({
        model: config.ai.model,
        messages,
        temperature: 0.4,
        response_format: { type: 'json_object' },
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`AI API ${res.status}: ${body.slice(0, 300)}`);
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = data.choices?.[0]?.message?.content;
    if (!content) throw new Error('AI API returned an empty response');
    return JSON.parse(content) as Record<string, unknown>;
  } finally {
    clearTimeout(timer);
  }
}

function normalisePriority(v: unknown): 'HOT' | 'WARM' | 'COLD' | null {
  const s = String(v ?? '').toUpperCase();
  return s === 'HOT' || s === 'WARM' || s === 'COLD' ? s : null;
}

function normaliseMessages(raw: unknown, fallback: FollowupMessages): FollowupMessages {
  const m = (raw ?? {}) as Record<string, unknown>;
  const pick = (k: string, fb: string) => (typeof m[k] === 'string' && (m[k] as string).trim() ? (m[k] as string).trim() : fb);
  return {
    hindi: pick('hindi', fallback.hindi),
    english: pick('english', fallback.english),
    hinglish: pick('hinglish', fallback.hinglish),
  };
}

export const openAICompatProvider: AIProvider = {
  name: `openai-compatible:${config.ai.model}`,
  async analyzeLead(input: LeadInput): Promise<LeadAnalysis> {
    // The demo result doubles as a validated shape-fallback if the model
    // omits or malforms any field — AI failure must never break the app.
    const fallback = await demoProvider.analyzeLead(input);
    try {
      const raw = await chatJSON([
        { role: 'system', content: LEAD_ANALYSIS_SYSTEM_PROMPT },
        { role: 'user', content: leadAnalysisUserPrompt(input) },
      ]);
      const priority = normalisePriority(raw.priority) ?? fallback.priority;
      const scoreNum = Number(raw.score);
      const days = Number(raw.recommended_followup_days);
      return {
        priority,
        score: Number.isFinite(scoreNum) ? Math.max(0, Math.min(100, Math.round(scoreNum))) : fallback.score,
        reason: typeof raw.reason === 'string' && raw.reason.trim() ? raw.reason.trim() : fallback.reason,
        recommended_action:
          typeof raw.recommended_action === 'string' && raw.recommended_action.trim()
            ? raw.recommended_action.trim()
            : fallback.recommended_action,
        recommended_followup_days: Number.isFinite(days) ? Math.max(0, Math.min(7, Math.round(days))) : fallback.recommended_followup_days,
        messages: normaliseMessages(raw.messages, fallback.messages),
        isDemo: false,
      };
    } catch (err) {
      console.error('[ai] provider failed, using demo fallback:', err instanceof Error ? err.message : err);
      return fallback;
    }
  },
};

/** Regenerate only the follow-up messages for a lead. */
export async function generateFollowupMessages(input: LeadInput): Promise<FollowupMessages & { isDemo: boolean }> {
  const fallback = (await demoProvider.analyzeLead(input)).messages;
  if (!config.ai.apiKey) return { ...fallback, isDemo: true };
  try {
    const raw = await chatJSON([
      { role: 'system', content: FOLLOWUP_SYSTEM_PROMPT },
      {
        role: 'user',
        content: [
          `Customer name: ${input.customerName}`,
          `Product/Service: ${input.product}`,
          input.quantity ? `Quantity: ${input.quantity}` : null,
          input.estimatedValue ? `Approximate budget: INR ${input.estimatedValue}` : null,
          input.notes ? `Notes: ${input.notes}` : null,
        ]
          .filter(Boolean)
          .join('\n'),
      },
    ]);
    return { ...normaliseMessages(raw, fallback), isDemo: false };
  } catch (err) {
    console.error('[ai] followup generation failed, using demo fallback:', err instanceof Error ? err.message : err);
    return { ...fallback, isDemo: true };
  }
}
