import express from 'express';
import { z } from 'zod';
import { nowIso } from '../config.js';
import { getDb } from '../db/connection.js';
import { asyncHandler, notFound } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';

export const customersRouter = express.Router();
customersRouter.use(requireAuth);

// ── GET /api/customers ─────────────────────────────────────────────────────
customersRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const q = String(req.query.q ?? '').trim();
    const page = Math.max(1, Number(req.query.page) || 1);
    const perPage = Math.min(100, Math.max(5, Number(req.query.per_page) || 20));

    const where: string[] = ['c.business_id = ?'];
    const params: unknown[] = [biz.id];
    if (q) {
      where.push('(c.name LIKE ? OR c.phone LIKE ? OR c.company LIKE ?)');
      const like = `%${q}%`;
      params.push(like, like, like);
    }
    const whereSql = where.join(' AND ');
    const db = getDb();

    const total = (db.prepare(`SELECT COUNT(*) AS n FROM customers c WHERE ${whereSql}`).get(...params) as { n: number }).n;
    const rows = db
      .prepare(
        `SELECT c.*,
           (SELECT COUNT(*) FROM leads l WHERE l.customer_id = c.id AND l.archived = 0) AS total_leads,
           (SELECT COUNT(*) FROM leads l WHERE l.customer_id = c.id AND l.archived = 0 AND l.status = 'WON') AS won_deals,
           (SELECT COALESCE(SUM(l.estimated_value), 0) FROM leads l WHERE l.customer_id = c.id AND l.archived = 0 AND l.status = 'WON') AS won_value,
           (SELECT COALESCE(SUM(l.estimated_value), 0) FROM leads l WHERE l.customer_id = c.id AND l.archived = 0 AND l.status NOT IN ('WON','LOST')) AS pipeline_value,
           (SELECT MAX(a.created_at) FROM activities a WHERE a.customer_id = c.id) AS last_interaction,
           (SELECT MAX(l.created_at) FROM leads l WHERE l.customer_id = c.id) AS last_lead_at
         FROM customers c
         WHERE ${whereSql}
         ORDER BY c.name COLLATE NOCASE ASC
         LIMIT ? OFFSET ?`
      )
      .all(...params, perPage, (page - 1) * perPage);

    res.json({
      data: rows,
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    });
  })
);

// ── GET /api/customers/:id ─────────────────────────────────────────────────
customersRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const db = getDb();
    const customer = db.prepare('SELECT * FROM customers WHERE id = ? AND business_id = ?').get(req.params.id, biz.id);
    if (!customer) throw notFound('This customer does not exist.');

    const leads = db
      .prepare(
        `SELECT * FROM leads WHERE customer_id = ? AND business_id = ? AND archived = 0 ORDER BY created_at DESC`
      )
      .all(req.params.id, biz.id);
    const quotations = db
      .prepare(
        `SELECT id, number, date, valid_until, status, grand_total, created_at
         FROM quotations WHERE customer_id = ? AND business_id = ? ORDER BY created_at DESC`
      )
      .all(req.params.id, biz.id);
    const activities = db
      .prepare('SELECT id, type, message, created_at FROM activities WHERE customer_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(req.params.id);

    res.json({ customer, leads, quotations, activities });
  })
);

// ── PUT /api/customers/:id ─────────────────────────────────────────────────
customersRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const body = z
      .object({
        name: z.string().trim().min(2).max(120).optional(),
        phone: z.string().trim().min(5).max(20).optional(),
        email: z.string().trim().max(120).optional(),
        company: z.string().trim().max(120).optional(),
        notes: z.string().trim().max(2000).optional(),
      })
      .parse(req.body);
    const db = getDb();
    const customer = db.prepare('SELECT id FROM customers WHERE id = ? AND business_id = ?').get(req.params.id, biz.id);
    if (!customer) throw notFound('This customer does not exist.');

    const sets: string[] = [];
    const params: unknown[] = [];
    for (const key of ['name', 'phone', 'email', 'company', 'notes'] as const) {
      if (body[key] !== undefined) {
        sets.push(`${key} = ?`);
        params.push(body[key]);
      }
    }
    if (sets.length > 0) {
      sets.push('updated_at = ?');
      db.prepare(`UPDATE customers SET ${sets.join(', ')} WHERE id = ? AND business_id = ?`).run(...params, nowIso(), req.params.id, biz.id);
    }
    res.json({ customer: db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id) });
  })
);
