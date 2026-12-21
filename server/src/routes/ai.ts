import express from 'express';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { asyncHandler, notFound } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { aiRateLimit } from '../middleware/rateLimit.js';
import { generateFollowupMessages, getProvider, providerLabel } from '../services/ai/index.js';
import type { LeadInput } from '../services/ai/types.js';
import { LEAD_SELECT } from '../util/serialize.js';
import { recordActivity } from '../services/activity.js';

export const aiRouter = express.Router();
aiRouter.use(requireAuth, aiRateLimit());

const leadPayloadSchema = z.object({
  customer_name: z.string().trim().min(1).max(120),
  phone: z.string().trim().max(20).optional(),
  product: z.string().trim().min(1).max(200),
  quantity: z.string().trim().max(80).optional(),
  estimated_value: z.coerce.number().min(0).optional(),
  source: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(4000).optional(),
});

function leadRowToInput(row: Record<string, unknown>): LeadInput {
  return {
    customerName: row.customer_name as string,
    phone: (row.customer_phone as string) || undefined,
    product: row.product as string,
    quantity: (row.quantity as string) || undefined,
    estimatedValue: (row.estimated_value as number) || undefined,
    source: (row.source as string) || undefined,
    notes: (row.notes as string) || undefined,
  };
}

aiRouter.get(
  '/status',
  asyncHandler(async (_req, res) => {
    res.json({ provider: providerLabel(), live: Boolean(getProvider() && providerLabel().startsWith('openai')) });
  })
);

/**
 * POST /api/ai/analyze-lead
 * Body: { lead_id } to analyse a saved lead (persists result), or a raw
 * lead payload to analyse without saving (useful while typing).
 */
aiRouter.post(
  '/analyze-lead',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const body = z.object({ lead_id: z.string().uuid().optional() }).parse(req.body);

    if (body.lead_id) {
      const row = db
        .prepare(`${LEAD_SELECT} WHERE l.id = ? AND l.business_id = ?`)
        .get(body.lead_id, req.business!.id) as Record<string, unknown> | undefined;
      if (!row) throw notFound('This lead does not exist.');
      const analysis = await getProvider().analyzeLead(leadRowToInput(row));
      // Persist so the lead detail page stays in sync.
      db.prepare(
        `UPDATE leads SET priority = ?, ai_score = ?, ai_reason = ?, ai_recommended_action = ?,
           ai_followup_days = ?, ai_messages = ?, ai_analyzed_at = ?, ai_is_demo = ?, updated_at = ?
         WHERE id = ?`
      ).run(
        analysis.priority,
        analysis.score,
        analysis.reason,
        analysis.recommended_action,
        analysis.recommended_followup_days,
        JSON.stringify(analysis.messages),
        new Date().toISOString(),
        analysis.isDemo ? 1 : 0,
        new Date().toISOString(),
        body.lead_id
      );
      res.json({ analysis });
      return;
    }

    const payload = leadPayloadSchema.parse(req.body);
    const analysis = await getProvider().analyzeLead({
      customerName: payload.customer_name,
      phone: payload.phone,
      product: payload.product,
      quantity: payload.quantity,
      estimatedValue: payload.estimated_value,
      source: payload.source,
      notes: payload.notes,
    });
    res.json({ analysis });
  })
);

/**
 * POST /api/ai/generate-followup
 * Body: { lead_id, language? } — regenerates (and persists) the three
 * WhatsApp follow-up messages for a lead.
 */
aiRouter.post(
  '/generate-followup',
  asyncHandler(async (req, res) => {
    const db = getDb();
    const body = z
      .object({
        lead_id: z.string().uuid(),
        language: z.enum(['hindi', 'english', 'hinglish']).optional(),
      })
      .parse(req.body);

    const row = db
      .prepare(`${LEAD_SELECT} WHERE l.id = ? AND l.business_id = ?`)
      .get(body.lead_id, req.business!.id) as Record<string, unknown> | undefined;
    if (!row) throw notFound('This lead does not exist.');

    const result = await generateFollowupMessages(leadRowToInput(row));
    db.prepare('UPDATE leads SET ai_messages = ?, ai_is_demo = ?, updated_at = ? WHERE id = ?').run(
      JSON.stringify(result),
      result.isDemo ? 1 : 0,
      new Date().toISOString(),
      body.lead_id
    );
    recordActivity(db, {
      businessId: req.business!.id,
      leadId: body.lead_id,
      customerId: row.customer_id as string,
      type: 'note_added',
      message: `AI follow-up message generated${result.isDemo ? ' (demo AI)' : ''}`,
    });
    res.json({ messages: result });
  })
);
