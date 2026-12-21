import express from 'express';
import { z } from 'zod';
import { istToday, newId, nowIso } from '../config.js';
import { getDb } from '../db/connection.js';
import { asyncHandler, badRequest, notFound } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { recordActivity } from '../services/activity.js';
import { daysFromToday } from '../config.js';

export const followupsRouter = express.Router();
followupsRouter.use(requireAuth);

const FOLLOWUP_SELECT = /* sql */ `
  SELECT f.*, l.product, l.estimated_value, l.priority AS lead_priority, l.status AS lead_status,
         l.ai_recommended_action, l.id AS lead_id2,
         c.name AS customer_name, c.phone AS customer_phone
  FROM followups f
  JOIN leads l ON l.id = f.lead_id
  JOIN customers c ON c.id = l.customer_id
`;

function shapeFollowerUp(row: Record<string, unknown>) {
  const due = row.due_date as string;
  const diff = daysFromToday(due);
  return {
    id: row.id as string,
    lead_id: row.lead_id as string,
    due_date: due,
    status: row.status as string,
    note: (row.note as string) ?? '',
    customer_name: row.customer_name as string,
    customer_phone: row.customer_phone as string,
    product: row.product as string,
    estimated_value: row.estimated_value as number,
    priority: (row.lead_priority as string) ?? null,
    lead_status: row.lead_status as string,
    ai_recommended_action: (row.ai_recommended_action as string) ?? '',
    overdue_days: row.status === 'pending' && diff < 0 ? Math.abs(diff) : 0,
    is_today: diff === 0,
  };
}

// ── GET /api/followups?grouped=1 ───────────────────────────────────────────
followupsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const db = getDb();
    const rows = db
      .prepare(
        `${FOLLOWUP_SELECT}
         WHERE f.business_id = ? AND f.status = 'pending'
         ORDER BY f.due_date ASC`
      )
      .all(biz.id) as unknown as Record<string, unknown>[];

    const items = rows.map(shapeFollowerUp);
    const grouped = {
      overdue: items.filter((i) => i.due_date < istToday()),
      today: items.filter((i) => i.due_date === istToday()),
      tomorrow: items.filter((i) => i.due_date === addOneDay(istToday())),
      upcoming: items.filter((i) => i.due_date > addOneDay(istToday())),
      all: items,
    };
    if (req.query.grouped === '1') {
      res.json(grouped);
    } else {
      res.json({ data: items });
    }
  })
);

function addOneDay(date: string): string {
  const t = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
  return new Date(t + 86_400_000).toISOString().slice(0, 10);
}

// ── PUT /api/followups/:id (reschedule) ────────────────────────────────────
followupsRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const body = z
      .object({
        due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
        note: z.string().trim().max(500).optional(),
      })
      .parse(req.body);
    const db = getDb();
    const fu = db.prepare('SELECT * FROM followups WHERE id = ? AND business_id = ?').get(req.params.id, biz.id) as
      | Record<string, unknown>
      | undefined;
    if (!fu) throw notFound('This follow-up does not exist.');

    db.prepare('UPDATE followups SET due_date = ?, note = COALESCE(?, note), updated_at = ? WHERE id = ?').run(
      body.due_date,
      body.note ?? null,
      nowIso(),
      req.params.id
    );
    db.prepare('UPDATE leads SET followup_date = ?, updated_at = ? WHERE id = ?').run(body.due_date, nowIso(), fu.lead_id);
    recordActivity(db, {
      businessId: biz.id,
      leadId: fu.lead_id as string,
      type: 'followup_rescheduled',
      message: `Follow-up moved to ${body.due_date}`,
    });
    const updated = db.prepare(`${FOLLOWUP_SELECT} WHERE f.id = ?`).get(req.params.id) as Record<string, unknown>;
    res.json({ followup: shapeFollowerUp(updated) });
  })
);

// ── POST /api/followups/:id/complete ───────────────────────────────────────
followupsRouter.post(
  '/:id/complete',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const body = z.object({ note: z.string().trim().max(500).optional() }).parse(req.body ?? {});
    const db = getDb();
    const fu = db.prepare('SELECT * FROM followups WHERE id = ? AND business_id = ?').get(req.params.id, biz.id) as
      | Record<string, unknown>
      | undefined;
    if (!fu) throw notFound('This follow-up does not exist.');
    if (fu.status === 'done') throw badRequest('This follow-up is already completed.');

    const now = nowIso();
    db.prepare("UPDATE followups SET status = 'done', done_at = ?, note = COALESCE(?, note), updated_at = ? WHERE id = ?").run(
      now,
      body.note ?? null,
      now,
      req.params.id
    );
    const leadId = fu.lead_id as string;
    const lead = db.prepare('SELECT status, last_contacted_at FROM leads WHERE id = ?').get(leadId) as
      | { status: string; last_contacted_at: string | null }
      | undefined;
    if (lead) {
      const nextStatus = lead.status === 'NEW' ? 'CONTACTED' : lead.status;
      db.prepare('UPDATE leads SET last_contacted_at = ?, status = ?, followup_date = NULL, updated_at = ? WHERE id = ?').run(
        now,
        nextStatus,
        now,
        leadId
      );
      recordActivity(db, {
        businessId: biz.id,
        leadId,
        type: 'followup_completed',
        message: `Follow-up completed${body.note ? ` — ${body.note}` : ''}`,
      });
      if (nextStatus !== lead.status) {
        recordActivity(db, { businessId: biz.id, leadId, type: 'status_changed', message: 'Status changed from New to Contacted' });
      }
    }
    res.json({ ok: true });
  })
);

// ── POST /api/followups (schedule manually) ────────────────────────────────
followupsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const body = z
      .object({
        lead_id: z.string().uuid(),
        due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Choose a valid date'),
        note: z.string().trim().max(500).optional().default(''),
      })
      .parse(req.body);
    const db = getDb();
    const lead = db.prepare('SELECT id, customer_id FROM leads WHERE id = ? AND business_id = ?').get(body.lead_id, biz.id) as
      | { id: string; customer_id: string }
      | undefined;
    if (!lead) throw notFound('This lead does not exist.');

    const id = newId();
    db.prepare(
      "INSERT INTO followups (id, business_id, lead_id, due_date, status, note, created_at, updated_at) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)"
    ).run(id, biz.id, body.lead_id, body.due_date, body.note, nowIso(), nowIso());
    db.prepare('UPDATE leads SET followup_date = ?, updated_at = ? WHERE id = ?').run(body.due_date, nowIso(), body.lead_id);
    recordActivity(db, {
      businessId: biz.id,
      leadId: body.lead_id,
      customerId: lead.customer_id,
      type: 'followup_scheduled',
      message: `Follow-up scheduled for ${body.due_date}${body.note ? ` — ${body.note}` : ''}`,
    });
    res.status(201).json({ ok: true, id });
  })
);
