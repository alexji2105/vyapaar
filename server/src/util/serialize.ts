import type { FollowupMessages } from '../services/ai/types.js';

/** Parse the stored AI messages JSON safely (DB row value -> object|null). */
export function parseAiMessages(raw: unknown): FollowupMessages | null {
  if (!raw) return null;
  if (typeof raw === 'object') return raw as FollowupMessages;
  try {
    return JSON.parse(String(raw)) as FollowupMessages;
  } catch {
    return null;
  }
}

interface LeadRow {
  [key: string]: unknown;
}

/** Convert a lead DB row into the API shape the frontend expects. */
export function leadToJson(row: LeadRow) {
  return {
    id: row.id as string,
    business_id: row.business_id as string,
    customer_id: row.customer_id as string,
    customer_name: (row.customer_name as string) ?? '',
    customer_phone: (row.customer_phone as string) ?? '',
    customer_company: (row.customer_company as string) ?? '',
    product: row.product as string,
    quantity: (row.quantity as string) ?? '',
    estimated_value: (row.estimated_value as number) ?? 0,
    source: (row.source as string) ?? '',
    notes: (row.notes as string) ?? '',
    status: row.status as string,
    priority: (row.priority as string) ?? null,
    ai_score: (row.ai_score as number) ?? null,
    ai_reason: (row.ai_reason as string) ?? '',
    ai_recommended_action: (row.ai_recommended_action as string) ?? '',
    ai_followup_days: (row.ai_followup_days as number) ?? null,
    ai_messages: parseAiMessages(row.ai_messages),
    ai_analyzed_at: (row.ai_analyzed_at as string) ?? null,
    ai_is_demo: Boolean(row.ai_is_demo),
    followup_date: (row.followup_date as string) ?? null,
    last_contacted_at: (row.last_contacted_at as string) ?? null,
    archived: Boolean(row.archived),
    created_at: row.created_at as string,
    updated_at: row.updated_at as string,
  };
}

export const LEAD_SELECT = /* sql */ `
  SELECT l.*,
         c.name AS customer_name,
         c.phone AS customer_phone,
         c.company AS customer_company
  FROM leads l
  JOIN customers c ON c.id = l.customer_id
`;
