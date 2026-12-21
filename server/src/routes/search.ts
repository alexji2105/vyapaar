import express from 'express';
import { getDb } from '../db/connection.js';
import { asyncHandler } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';

export const searchRouter = express.Router();
searchRouter.use(requireAuth);

/** Global search across customers, leads and quotation numbers. */
searchRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) {
      res.json({ leads: [], customers: [], quotations: [] });
      return;
    }
    const like = `%${q}%`;
    const db = getDb();

    const leads = db
      .prepare(
        `SELECT l.id, l.product, l.status, l.priority, l.estimated_value, c.name AS customer_name
         FROM leads l JOIN customers c ON c.id = l.customer_id
         WHERE l.business_id = ? AND l.archived = 0 AND (c.name LIKE ? OR l.product LIKE ? OR c.phone LIKE ?)
         ORDER BY l.created_at DESC LIMIT 5`
      )
      .all(biz.id, like, like, like);

    const customers = db
      .prepare(
        `SELECT id, name, phone, company FROM customers
         WHERE business_id = ? AND (name LIKE ? OR phone LIKE ? OR company LIKE ?)
         ORDER BY name COLLATE NOCASE LIMIT 5`
      )
      .all(biz.id, like, like, like);

    const quotations = db
      .prepare(
        `SELECT qt.id, qt.number, qt.status, qt.grand_total, c.name AS customer_name
         FROM quotations qt LEFT JOIN customers c ON c.id = qt.customer_id
         WHERE qt.business_id = ? AND (qt.number LIKE ? OR c.name LIKE ?)
         ORDER BY qt.created_at DESC LIMIT 5`
      )
      .all(biz.id, like, like);

    res.json({ leads, customers, quotations });
  })
);
