import express from 'express';
import { z } from 'zod';
import { addDays, istToday, newId, nowIso } from '../config.js';
import { getDb, tx, val } from '../db/connection.js';
import { asyncHandler, notFound } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { recordActivity } from '../services/activity.js';
import { getProvider } from '../services/ai/index.js';
import { LEAD_SELECT, leadToJson } from '../util/serialize.js';

export const leadsRouter = express.Router();
leadsRouter.use(requireAuth);

export const LEAD_SOURCES = [
  'WhatsApp',
  'Phone',
  'IndiaMART',
  'Website',
  'Instagram',
  'Facebook',
  'Referral',
  'Walk-in',
  'Other',
] as const;

export const LEAD_STATUSES = ['NEW', 'CONTACTED', 'QUOTATION_SENT', 'FOLLOW_UP_DUE', 'WON', 'LOST'] as const;

const phoneDigits = (p: string) => p.replace(/\D/g, '');

/** Find a customer by phone within the business, or create one. */
export function upsertCustomer(businessId: string, name: string, phone: string, existingId?: string | null): string {
  const db = getDb();
  if (existingId) {
    const row = db.prepare('SELECT id FROM customers WHERE id = ? AND business_id = ?').get(existingId, businessId);
    if (row) return existingId;
  }
  const digits = phoneDigits(phone).slice(-12);
  const found = db
    .prepare('SELECT id FROM customers WHERE business_id = ? AND phone IN (?, ?)')
    .get(businessId, phone.trim(), digits) as { id: string } | undefined;
  if (found) return found.id;
  const id = newId();
  db.prepare(
    'INSERT INTO customers (id, business_id, name, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, businessId, name.trim(), phone.trim(), nowIso(), nowIso());
  return id;
}

/** Keep at most one pending follow-up per lead; reschedule it to `dueDate`. */
export function syncPendingFollowup(businessId: string, leadId: string, dueDate: string, note = ''): void {
  const db = getDb();
  const pending = db
    .prepare("SELECT id, due_date FROM followups WHERE lead_id = ? AND status = 'pending' ORDER BY due_date ASC")
    .all(leadId) as Array<{ id: string; due_date: string }>;
  if (pending.length > 0) {
    // Reschedule the earliest pending one; retire any duplicates beyond it.
    db.prepare('UPDATE followups SET due_date = ?, note = ?, updated_at = ? WHERE id = ?').run(dueDate, note, nowIso(), pending[0].id);
    if (pending.length > 1) {
      const extra = pending.slice(1).map((p) => p.id);
      db.prepare(`UPDATE followups SET status = 'done', done_at = ?, updated_at = ? WHERE id IN (${extra.map(() => '?').join(',')})`).run(nowIso(), nowIso(), ...extra);
    }
  } else {
    db.prepare(
      "INSERT INTO followups (id, business_id, lead_id, due_date, status, note, created_at, updated_at) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)"
    ).run(newId(), businessId, leadId, dueDate, note, nowIso(), nowIso());
  }
}

/** Run AI analysis on a lead's enquiry data and persist the result. */
async function analyzeAndPersistLead(leadId: string): Promise<void> {
  const db = getDb();
  const lead = db
    .prepare(
      `SELECT l.*, c.name AS customer_name, c.phone AS customer_phone
       FROM leads l JOIN customers c ON c.id = l.customer_id WHERE l.id = ?`
    )
    .get(leadId) as Record<string, unknown> | undefined;
  if (!lead) return;

  const analysis = await getProvider().analyzeLead({
    customerName: lead.customer_name as string,
    phone: lead.customer_phone as string,
    product: lead.product as string,
    quantity: (lead.quantity as string) || undefined,
    estimatedValue: (lead.estimated_value as number) || undefined,
    source: (lead.source as string) || undefined,
    notes: (lead.notes as string) || undefined,
  });

  const suggestedDate = addDays(istToday(), analysis.recommended_followup_days);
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
    nowIso(),
    analysis.isDemo ? 1 : 0,
    nowIso(),
    leadId
  );

  recordActivity(db, {
    businessId: lead.business_id as string,
    leadId,
    customerId: lead.customer_id as string,
    type: 'ai_analyzed',
    message: `AI classified this lead as ${analysis.priority}${analysis.isDemo ? ' (demo AI)' : ''}: ${analysis.reason}`,
    meta: { priority: analysis.priority, score: analysis.score },
  });

  // If the owner did not pick a follow-up date, use the AI recommendation.
  const existingPending = db
    .prepare("SELECT id FROM followups WHERE lead_id = ? AND status = 'pending'")
    .get(leadId);
  if (!existingPending) {
    db.prepare('UPDATE leads SET followup_date = ? WHERE id = ?').run(suggestedDate, leadId);
    syncPendingFollowup(lead.business_id as string, leadId, suggestedDate, analysis.recommended_action);
    recordActivity(db, {
      businessId: lead.business_id as string,
      leadId,
      customerId: lead.customer_id as string,
      type: 'followup_scheduled',
      message: `Follow-up scheduled for ${suggestedDate}`,
    });
  }
}

// ── GET /api/leads ─────────────────────────────────────────────────────────
leadsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const q = String(req.query.q ?? '').trim();
    const status = String(req.query.status ?? '');
    const priority = String(req.query.priority ?? '');
    const source = String(req.query.source ?? '');
    const archived = req.query.archived === '1' ? 1 : 0;
    const sort = String(req.query.sort ?? 'recent');
    const page = Math.max(1, Number(req.query.page) || 1);
    const perPage = Math.min(100, Math.max(5, Number(req.query.per_page) || 20));

    const where: string[] = ['l.business_id = ?', 'l.archived = ?'];
    const params: unknown[] = [biz.id, archived];
    if (q) {
      where.push('(c.name LIKE ? OR l.product LIKE ? OR c.phone LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    if (status && LEAD_STATUSES.includes(status as (typeof LEAD_STATUSES)[number])) {
      where.push('l.status = ?');
      params.push(status);
    }
    if (['HOT', 'WARM', 'COLD'].includes(priority)) {
      where.push('l.priority = ?');
      params.push(priority);
    }
    if (source) {
      where.push('l.source = ?');
      params.push(source);
    }

    const orderBy =
      {
        recent: 'l.created_at DESC',
        value_high: 'l.estimated_value DESC',
        value_low: 'l.estimated_value ASC',
        followup: 'l.followup_date IS NULL, l.followup_date ASC',
        priority: `CASE l.priority WHEN 'HOT' THEN 0 WHEN 'WARM' THEN 1 ELSE 2 END, l.estimated_value DESC`,
      }[sort] ?? 'l.created_at DESC';

    const db = getDb();
    const whereSql = where.join(' AND ');
    const total = (db.prepare(`SELECT COUNT(*) AS n FROM leads l JOIN customers c ON c.id = l.customer_id WHERE ${whereSql}`).get(...params) as { n: number }).n;
    const rows = db
      .prepare(`${LEAD_SELECT} WHERE ${whereSql} ORDER BY ${orderBy} LIMIT ? OFFSET ?`)
      .all(...params, perPage, (page - 1) * perPage);

    res.json({
      data: (rows as unknown[]).map((r) => leadToJson(r as Record<string, unknown>)),
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    });
  })
);

// ── POST /api/leads ────────────────────────────────────────────────────────
leadsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const body = z
      .object({
        customer_name: z.string().trim().min(2, 'Customer name is required').max(120),
        phone: z.string().trim().min(5, 'Enter a valid phone number').max(20),
        product: z.string().trim().min(2, 'Product or service is required').max(200),
        quantity: z.string().trim().max(80).optional().default(''),
        estimated_value: z.coerce.number().min(0).max(1e12).optional().default(0),
        source: z.enum(LEAD_SOURCES).optional().default('Other'),
        notes: z.string().trim().max(4000).optional().default(''),
        followup_date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the date picker to choose a follow-up date')
          .optional()
          .or(z.literal(''))
          .transform((v) => v || null),
        analyze: z.boolean().optional().default(true),
      })
      .parse(req.body);

    const db = getDb();
    const customerId = upsertCustomer(biz.id, body.customer_name, body.phone);
    const customer = db.prepare('SELECT id, name, phone FROM customers WHERE id = ?').get(customerId) as { name: string };

    const leadId = newId();
    const now = nowIso();
    tx(db, () => {
      db.prepare(
        `INSERT INTO leads (id, business_id, customer_id, product, quantity, estimated_value, source, notes,
                            status, followup_date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'NEW', ?, ?, ?)`
      ).run(
        leadId,
        biz.id,
        customerId,
        body.product,
        body.quantity,
        body.estimated_value,
        body.source,
        body.notes,
        val(body.followup_date),
        now,
        now
      );
      recordActivity(db, {
        businessId: biz.id,
        leadId,
        customerId,
        type: 'lead_created',
        message: `New enquiry: ${customer.name} — ${body.product}${body.estimated_value ? ` (${body.estimated_value})` : ''}`,
        meta: { source: body.source },
      });
      if (body.followup_date) {
        syncPendingFollowup(biz.id, leadId, body.followup_date);
        recordActivity(db, {
          businessId: biz.id,
          leadId,
          customerId,
          type: 'followup_scheduled',
          message: `Follow-up scheduled for ${body.followup_date}`,
        });
      }
    });

    // AI analysis runs right after save; a failure here must not fail the save.
    if (body.analyze) {
      try {
        await analyzeAndPersistLead(leadId);
      } catch (err) {
        console.error('[ai] analysis failed on create:', err instanceof Error ? err.message : err);
      }
    }

    const row = db.prepare(`${LEAD_SELECT} WHERE l.id = ?`).get(leadId);
    res.status(201).json({ lead: leadToJson(row as Record<string, unknown>) });
  })
);

// ── GET /api/leads/:id ─────────────────────────────────────────────────────
leadsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const db = getDb();
    const row = db.prepare(`${LEAD_SELECT} WHERE l.id = ? AND l.business_id = ?`).get(req.params.id, biz.id) as
      | Record<string, unknown>
      | undefined;
    if (!row) throw notFound('This lead does not exist.');

    const followups = db
      .prepare('SELECT * FROM followups WHERE lead_id = ? ORDER BY due_date ASC, created_at DESC')
      .all(req.params.id);
    const quotations = db
      .prepare(
        `SELECT id, number, date, valid_until, status, grand_total, created_at
         FROM quotations WHERE lead_id = ? ORDER BY created_at DESC`
      )
      .all(req.params.id);
    const activities = db
      .prepare('SELECT id, type, message, created_at FROM activities WHERE lead_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(req.params.id);

    res.json({
      lead: leadToJson(row),
      followups,
      quotations,
      activities,
    });
  })
);

// ── PUT /api/leads/:id ─────────────────────────────────────────────────────
leadsRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const db = getDb();
    const lead = db.prepare('SELECT * FROM leads WHERE id = ? AND business_id = ?').get(req.params.id, biz.id) as
      | Record<string, unknown>
      | undefined;
    if (!lead) throw notFound('This lead does not exist.');

    const body = z
      .object({
        customer_name: z.string().trim().min(2).max(120).optional(),
        phone: z.string().trim().min(5).max(20).optional(),
        product: z.string().trim().min(2).max(200).optional(),
        quantity: z.string().trim().max(80).optional(),
        estimated_value: z.coerce.number().min(0).max(1e12).optional(),
        source: z.enum(LEAD_SOURCES).optional(),
        notes: z.string().trim().max(4000).optional(),
        status: z.enum(LEAD_STATUSES).optional(),
        followup_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')).transform((v) => v || null),
        ai_messages: z.record(z.string()).optional(),
        archived: z.boolean().optional(),
      })
      .parse(req.body);

    const customerId = lead.customer_id as string;
    const now = nowIso();

    tx(db, () => {
      const sets: string[] = [];
      const params: unknown[] = [];

      if (body.customer_name || body.phone) {
        if (body.customer_name) {
          db.prepare('UPDATE customers SET name = ?, updated_at = ? WHERE id = ?').run(body.customer_name, now, customerId);
        }
        if (body.phone) {
          db.prepare('UPDATE customers SET phone = ?, updated_at = ? WHERE id = ?').run(body.phone, now, customerId);
        }
      }
      const fieldMap: Record<string, string> = {
        product: 'product',
        quantity: 'quantity',
        source: 'source',
        notes: 'notes',
      };
      for (const [key, col] of Object.entries(fieldMap)) {
        if (body[key as keyof typeof body] !== undefined) {
          sets.push(`${col} = ?`);
          params.push(body[key as keyof typeof body]);
        }
      }
      if (body.estimated_value !== undefined) {
        sets.push('estimated_value = ?');
        params.push(body.estimated_value);
      }
      if (body.ai_messages) {
        sets.push('ai_messages = ?');
        params.push(JSON.stringify(body.ai_messages));
      }
      if (body.archived !== undefined) {
        sets.push('archived = ?');
        params.push(body.archived ? 1 : 0);
      }

      // Status change + side effects.
      const oldStatus = lead.status as string;
      if (body.status && body.status !== oldStatus) {
        sets.push('status = ?');
        params.push(body.status);
        if (body.status === 'WON') sets.push('won_at = ?'), params.push(now);
        if (body.status === 'LOST') sets.push('lost_at = ?'), params.push(now);
        if (body.status === 'CONTACTED' && !lead.last_contacted_at) {
          sets.push('last_contacted_at = ?');
          params.push(now);
        }
      }
      // Follow-up date sync (explicit '' clears it).
      if (body.followup_date !== undefined) {
        sets.push('followup_date = ?');
        params.push(body.followup_date);
        if (body.followup_date) syncPendingFollowup(biz.id, req.params.id, body.followup_date);
      }

      if (sets.length > 0) {
        sets.push('updated_at = ?');
        params.push(now, req.params.id, biz.id);
        db.prepare(`UPDATE leads SET ${sets.join(', ')} WHERE id = ? AND business_id = ?`).run(...params);
      }

      // Activities for the changes worth remembering.
      if (body.archived === true) {
        recordActivity(db, { businessId: biz.id, leadId: req.params.id, customerId, type: 'lead_archived', message: 'Lead archived' });
      } else if (body.archived === false) {
        recordActivity(db, { businessId: biz.id, leadId: req.params.id, customerId, type: 'lead_updated', message: 'Lead restored' });
      }
      if (body.status && body.status !== oldStatus) {
        const type = body.status === 'WON' ? 'lead_won' : body.status === 'LOST' ? 'lead_lost' : 'status_changed';
        const labels: Record<string, string> = {
          NEW: 'New',
          CONTACTED: 'Contacted',
          QUOTATION_SENT: 'Quotation Sent',
          FOLLOW_UP_DUE: 'Follow-up Due',
          WON: 'Won',
          LOST: 'Lost',
        };
        recordActivity(db, {
          businessId: biz.id,
          leadId: req.params.id,
          customerId,
          type,
          message: `Status changed from ${labels[oldStatus] ?? oldStatus} to ${labels[body.status]}`,
          meta: { from: oldStatus, to: body.status },
        });
      } else if (
        !body.status &&
        (body.product !== undefined || body.estimated_value !== undefined || body.notes !== undefined)
      ) {
        recordActivity(db, { businessId: biz.id, leadId: req.params.id, customerId, type: 'lead_updated', message: 'Lead details updated' });
      }
    });

    const row = db.prepare(`${LEAD_SELECT} WHERE l.id = ?`).get(req.params.id);
    res.json({ lead: leadToJson(row as Record<string, unknown>) });
  })
);

// ── DELETE /api/leads/:id (archive) ────────────────────────────────────────
leadsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const db = getDb();
    const lead = db.prepare('SELECT * FROM leads WHERE id = ? AND business_id = ?').get(req.params.id, biz.id);
    if (!lead) throw notFound('This lead does not exist.');
    db.prepare('UPDATE leads SET archived = 1, updated_at = ? WHERE id = ?').run(nowIso(), req.params.id);
    recordActivity(db, {
      businessId: biz.id,
      leadId: req.params.id,
      customerId: (lead as Record<string, unknown>).customer_id as string,
      type: 'lead_archived',
      message: 'Lead archived',
    });
    res.json({ ok: true, archived: true });
  })
);

// ── POST /api/leads/:id/analyze ────────────────────────────────────────────
leadsRouter.post(
  '/:id/analyze',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const db = getDb();
    const lead = db.prepare('SELECT id FROM leads WHERE id = ? AND business_id = ?').get(req.params.id, biz.id);
    if (!lead) throw notFound('This lead does not exist.');
    await analyzeAndPersistLead(req.params.id);
    const row = db.prepare(`${LEAD_SELECT} WHERE l.id = ?`).get(req.params.id);
    res.json({ lead: leadToJson(row as Record<string, unknown>) });
  })
);

// ── POST /api/leads/:id/followup ───────────────────────────────────────────
leadsRouter.post(
  '/:id/followup',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const body = z
      .object({
        due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
        note: z.string().trim().max(500).optional().default(''),
      })
      .parse(req.body);
    const db = getDb();
    const lead = db.prepare('SELECT * FROM leads WHERE id = ? AND business_id = ?').get(req.params.id, biz.id) as
      | Record<string, unknown>
      | undefined;
    if (!lead) throw notFound('This lead does not exist.');

    syncPendingFollowup(biz.id, req.params.id, body.due_date, body.note);
    db.prepare('UPDATE leads SET followup_date = ?, updated_at = ? WHERE id = ?').run(body.due_date, nowIso(), req.params.id);
    recordActivity(db, {
      businessId: biz.id,
      leadId: req.params.id,
      customerId: lead.customer_id as string,
      type: 'followup_scheduled',
      message: `Follow-up scheduled for ${body.due_date}${body.note ? ` — ${body.note}` : ''}`,
    });
    res.status(201).json({ ok: true });
  })
);
