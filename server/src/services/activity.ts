import { newId, nowIso } from '../config.js';
import type { Db } from '../db/connection.js';

export type ActivityType =
  | 'lead_created'
  | 'ai_analyzed'
  | 'status_changed'
  | 'lead_won'
  | 'lead_lost'
  | 'lead_archived'
  | 'lead_updated'
  | 'followup_scheduled'
  | 'followup_completed'
  | 'followup_rescheduled'
  | 'quotation_created'
  | 'quotation_sent'
  | 'quotation_updated'
  | 'quotation_status'
  | 'note_added';

export interface ActivityInput {
  businessId: string;
  leadId?: string | null;
  customerId?: string | null;
  type: ActivityType;
  message: string;
  meta?: Record<string, unknown>;
  createdAt?: string;
}

/** Append to the business activity feed + lead/customer timelines. */
export function recordActivity(db: Db, input: ActivityInput): void {
  db.prepare(
    `INSERT INTO activities (id, business_id, lead_id, customer_id, type, message, meta, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    newId(),
    input.businessId,
    input.leadId ?? null,
    input.customerId ?? null,
    input.type,
    input.message,
    JSON.stringify(input.meta ?? {}),
    input.createdAt ?? nowIso()
  );
}
