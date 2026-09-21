import express from 'express';
import { z } from 'zod';
import { addDays, istToday, newId, nowIso } from '../config.js';
import { getDb, tx } from '../db/connection.js';
import { asyncHandler, badRequest, notFound } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { recordActivity } from '../services/activity.js';
import { buildQuotationPdf } from '../services/pdf.js';
import { upsertCustomer } from './leads.js';

export const quotationsRouter = express.Router();
quotationsRouter.use(requireAuth);

export const QUOTATION_STATUSES = ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED'] as const;

const itemSchema = z.object({
  name: z.string().trim().min(1, 'Item name is required').max(200),
  description: z.string().trim().max(1000).optional().default(''),
  quantity: z.coerce.number().min(0).max(1e9),
  unit_price: z.coerce.number().min(0).max(1e12),
  discount_pct: z.coerce.number().min(0).max(100).optional().default(0),
  tax_rate: z.coerce.number().min(0).max(50).optional().default(0),
});

/** Single source of truth for line + totals math (used by API, PDF, preview). */
export function computeTotals(items: Array<z.infer<typeof itemSchema>>) {
  let subtotal = 0;
  let discountTotal = 0;
  let taxTotal = 0;
  const lines = items.map((it) => {
    const gross = it.quantity * it.unit_price;
    const discount = (gross * it.discount_pct) / 100;
    const taxable = gross - discount;
    const tax = (taxable * it.tax_rate) / 100;
    subtotal += gross;
    discountTotal += discount;
    taxTotal += tax;
    return { ...it, line_total: round2(taxable + tax) };
  });
  return {
    lines,
    subtotal: round2(subtotal),
    discount_total: round2(discountTotal),
    tax_total: round2(taxTotal),
    grand_total: round2(subtotal - discountTotal + taxTotal),
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

function nextQuotationNumber(businessId: string): string {
  const db = getDb();
  const year = istToday().slice(0, 4);
  const count = (db.prepare('SELECT COUNT(*) AS n FROM quotations WHERE business_id = ?').get(businessId) as { n: number }).n;
  return `QT-${year}-${String(count + 1).padStart(4, '0')}`;
}

/** Creating/sending a quotation advances the parent lead's pipeline status. */
function advanceLeadForQuotation(db: ReturnType<typeof getDb>, businessId: string, leadId: string | null, status: string, quotationId: string) {
  if (!leadId) return;
  const lead = db.prepare('SELECT * FROM leads WHERE id = ? AND business_id = ?').get(leadId, businessId) as
    | Record<string, unknown>
    | undefined;
  if (!lead) return;
  const now = nowIso();
  if (status === 'SENT' && !['WON', 'LOST'].includes(lead.status as string) && lead.status !== 'QUOTATION_SENT') {
    db.prepare('UPDATE leads SET status = ?, last_contacted_at = ?, updated_at = ? WHERE id = ?').run('QUOTATION_SENT', now, now, leadId);
    recordActivity(db, { businessId, leadId, customerId: lead.customer_id as string, type: 'status_changed', message: 'Status changed to Quotation Sent' });
  }
  recordActivity(db, {
    businessId,
    leadId,
    customerId: lead.customer_id as string,
    type: status === 'SENT' ? 'quotation_sent' : 'quotation_created',
    message: status === 'SENT' ? `Quotation sent to customer` : 'Quotation created',
    meta: { quotation_id: quotationId },
  });
}

const quotationHeaderSchema = z.object({
  lead_id: z.string().uuid().optional().or(z.literal('')).transform((v) => v || undefined),
  customer_id: z.string().uuid().optional().or(z.literal('')).transform((v) => v || undefined),
  customer_name: z.string().trim().max(120).optional(),
  customer_phone: z.string().trim().max(20).optional(),
  number: z.string().trim().max(30).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  valid_until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  terms: z.string().trim().max(4000).optional(),
  payment_details: z.string().trim().max(2000).optional(),
  notes: z.string().trim().max(2000).optional(),
  status: z.enum(QUOTATION_STATUSES).optional(),
});

const createSchema = quotationHeaderSchema.extend({ items: z.array(itemSchema).min(1, 'Add at least one item') });

// ── GET /api/quotations ────────────────────────────────────────────────────
quotationsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const q = String(req.query.q ?? '').trim();
    const status = String(req.query.status ?? '');
    const page = Math.max(1, Number(req.query.page) || 1);
    const perPage = Math.min(100, Math.max(5, Number(req.query.per_page) || 20));

    const where: string[] = ['qt.business_id = ?'];
    const params: unknown[] = [biz.id];
    if (q) {
      where.push('(qt.number LIKE ? OR c.name LIKE ?)');
      params.push(`%${q}%`, `%${q}%`);
    }
    if (status && QUOTATION_STATUSES.includes(status as (typeof QUOTATION_STATUSES)[number])) {
      where.push('qt.status = ?');
      params.push(status);
    }
    const whereSql = where.join(' AND ');
    const db = getDb();
    const total = (
      db.prepare(`SELECT COUNT(*) AS n FROM quotations qt LEFT JOIN customers c ON c.id = qt.customer_id WHERE ${whereSql}`).get(...params) as { n: number }
    ).n;
    const rows = db
      .prepare(
        `SELECT qt.*, c.name AS customer_name, c.phone AS customer_phone, c.company AS customer_company,
           (SELECT COUNT(*) FROM quotation_items qi WHERE qi.quotation_id = qt.id) AS item_count
         FROM quotations qt LEFT JOIN customers c ON c.id = qt.customer_id
         WHERE ${whereSql}
         ORDER BY qt.created_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, perPage, (page - 1) * perPage);

    res.json({ data: rows, page, per_page: perPage, total, total_pages: Math.max(1, Math.ceil(total / perPage)) });
  })
);

// ── POST /api/quotations ───────────────────────────────────────────────────
quotationsRouter.post(
  '/',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const body = createSchema.parse(req.body);
    const db = getDb();

    // Resolve the customer: existing id, the parent lead's customer, or a
    // name/phone pair (creates a new customer).
    let customerId = body.customer_id ?? null;
    if (!customerId && !body.customer_name && body.lead_id) {
      const parentLead = db.prepare('SELECT customer_id FROM leads WHERE id = ? AND business_id = ?').get(body.lead_id, biz.id) as
        | { customer_id: string }
        | undefined;
      if (parentLead) customerId = parentLead.customer_id;
    }
    if (!customerId) {
      if (!body.customer_name || !body.customer_phone) {
        throw badRequest('Select an existing customer or enter a name and phone number.');
      }
      customerId = upsertCustomer(biz.id, body.customer_name, body.customer_phone);
    } else {
      const exists = db.prepare('SELECT id FROM customers WHERE id = ? AND business_id = ?').get(customerId, biz.id);
      if (!exists) throw badRequest('That customer does not exist in your business.');
    }
    const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(customerId) as Record<string, unknown>;

    const totals = computeTotals(body.items);
    const date = body.date ?? istToday();
    const validUntil = body.valid_until ?? addDays(date, biz.quotation_validity_days || 15);
    const number = body.number?.trim() || nextQuotationNumber(biz.id);
    const status = body.status ?? 'DRAFT';
    const id = newId();

    tx(db, () => {
      db.prepare(
        `INSERT INTO quotations (id, business_id, lead_id, customer_id, number, date, valid_until, status,
                                 subtotal, discount_total, tax_total, grand_total, terms, payment_details, notes, sent_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        biz.id,
        body.lead_id ?? null,
        customerId,
        number,
        date,
        validUntil,
        status,
        totals.subtotal,
        totals.discount_total,
        totals.tax_total,
        totals.grand_total,
        body.terms ?? biz.terms_text ?? '',
        body.payment_details ?? biz.payment_terms ?? '',
        body.notes ?? '',
        status === 'SENT' ? nowIso() : null,
        nowIso(),
        nowIso()
      );
      totals.lines.forEach((line, i) => {
        db.prepare(
          `INSERT INTO quotation_items (id, quotation_id, position, name, description, quantity, unit_price, discount_pct, tax_rate, line_total)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).run(newId(), id, i, line.name, line.description, line.quantity, line.unit_price, line.discount_pct, line.tax_rate, line.line_total);
      });
      advanceLeadForQuotation(db, biz.id, body.lead_id ?? null, status, id);
      if (!body.lead_id) {
        recordActivity(db, { businessId: biz.id, customerId, type: 'quotation_created', message: `Quotation ${number} created for ${customer.name}` });
      }
    });

    res.status(201).json({ quotation: getQuotationFull(db, id, biz.id) });
  })
);

interface QuotationFull {
  [key: string]: unknown;
  items: unknown[];
}

function getQuotationFull(db: ReturnType<typeof getDb>, id: string, businessId: string): QuotationFull | null {
  const quotation = db
    .prepare(
      `SELECT qt.*, c.name AS customer_name, c.phone AS customer_phone, c.email AS customer_email, c.company AS customer_company
       FROM quotations qt LEFT JOIN customers c ON c.id = qt.customer_id
       WHERE qt.id = ? AND qt.business_id = ?`
    )
    .get(id, businessId) as Record<string, unknown> | undefined;
  if (!quotation) return null;
  const items = db.prepare('SELECT * FROM quotation_items WHERE quotation_id = ? ORDER BY position ASC').all(id);
  const lead = quotation.lead_id
    ? db.prepare('SELECT id, product, status FROM leads WHERE id = ?').get(quotation.lead_id)
    : null;
  return { ...quotation, items, lead };
}

// ── GET /api/quotations/:id ────────────────────────────────────────────────
quotationsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const quotation = getQuotationFull(getDb(), req.params.id, req.business!.id);
    if (!quotation) throw notFound('This quotation does not exist.');
    res.json({ quotation });
  })
);

// ── PUT /api/quotations/:id ────────────────────────────────────────────────
quotationsRouter.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const body = createSchema.partial().extend({ items: z.array(itemSchema).optional() }).parse(req.body);
    const db = getDb();
    const existing = db.prepare('SELECT * FROM quotations WHERE id = ? AND business_id = ?').get(req.params.id, biz.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) throw notFound('This quotation does not exist.');

    const now = nowIso();
    tx(db, () => {
      const sets: string[] = [];
      const params: unknown[] = [];
      for (const key of ['date', 'valid_until', 'terms', 'payment_details', 'notes'] as const) {
        if (body[key] !== undefined) {
          sets.push(`${key} = ?`);
          params.push(body[key]);
        }
      }
      if (body.number !== undefined) {
        sets.push('number = ?');
        params.push(body.number);
      }
      const oldStatus = existing.status as string;
      if (body.status && body.status !== oldStatus) {
        sets.push('status = ?');
        params.push(body.status);
        if (body.status === 'SENT' && !existing.sent_at) {
          sets.push('sent_at = ?');
          params.push(now);
        }
      }
      if (body.items) {
        const totals = computeTotals(body.items);
        db.prepare('DELETE FROM quotation_items WHERE quotation_id = ?').run(req.params.id);
        totals.lines.forEach((line, i) => {
          db.prepare(
            `INSERT INTO quotation_items (id, quotation_id, position, name, description, quantity, unit_price, discount_pct, tax_rate, line_total)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(newId(), req.params.id, i, line.name, line.description, line.quantity, line.unit_price, line.discount_pct, line.tax_rate, line.line_total);
        });
        sets.push('subtotal = ?', 'discount_total = ?', 'tax_total = ?', 'grand_total = ?');
        params.push(totals.subtotal, totals.discount_total, totals.tax_total, totals.grand_total);
      }
      if (sets.length > 0) {
        sets.push('updated_at = ?');
        db.prepare(`UPDATE quotations SET ${sets.join(', ')} WHERE id = ? AND business_id = ?`).run(...params, now, req.params.id, biz.id);
      }
      if (body.status && body.status !== oldStatus) {
        recordActivity(db, {
          businessId: biz.id,
          leadId: (existing.lead_id as string) ?? null,
          customerId: (existing.customer_id as string) ?? null,
          type: 'quotation_status',
          message: `Quotation ${existing.number} marked ${body.status}`,
          meta: { from: oldStatus, to: body.status },
        });
        if (body.status === 'SENT') {
          advanceLeadForQuotation(db, biz.id, (existing.lead_id as string) ?? null, 'SENT', req.params.id);
        }
      }
    });

    res.json({ quotation: getQuotationFull(db, req.params.id, biz.id) });
  })
);

// ── DELETE /api/quotations/:id ─────────────────────────────────────────────
quotationsRouter.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const db = getDb();
    const existing = db.prepare('SELECT * FROM quotations WHERE id = ? AND business_id = ?').get(req.params.id, biz.id) as
      | Record<string, unknown>
      | undefined;
    if (!existing) throw notFound('This quotation does not exist.');
    db.prepare('DELETE FROM quotations WHERE id = ?').run(req.params.id);
    recordActivity(db, {
      businessId: biz.id,
      leadId: (existing.lead_id as string) ?? null,
      customerId: (existing.customer_id as string) ?? null,
      type: 'quotation_status',
      message: `Quotation ${existing.number} deleted`,
    });
    res.json({ ok: true });
  })
);

// ── GET /api/quotations/:id/pdf ────────────────────────────────────────────
quotationsRouter.get(
  '/:id/pdf',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const db = getDb();
    const quotation = getQuotationFull(db, req.params.id, biz.id);
    if (!quotation) throw notFound('This quotation does not exist.');

    try {
      const doc = buildQuotationPdf({
        business: {
          name: biz.name,
          address: biz.address,
          phone: biz.phone,
          email: biz.email,
          gstin: biz.gstin,
          logo: biz.logo || null,
        },
        quotation: {
          number: quotation.number as string,
          date: quotation.date as string,
          valid_until: quotation.valid_until as string,
          terms: (quotation.terms as string) ?? '',
          payment_details: (quotation.payment_details as string) ?? '',
          notes: (quotation.notes as string) ?? '',
          subtotal: quotation.subtotal as number,
          discount_total: quotation.discount_total as number,
          tax_total: quotation.tax_total as number,
          grand_total: quotation.grand_total as number,
        },
        customer: {
          name: (quotation.customer_name as string) ?? 'Customer',
          phone: (quotation.customer_phone as string) ?? '',
          email: (quotation.customer_email as string) ?? '',
          company: (quotation.customer_company as string) ?? '',
        },
        items: (quotation.items as Array<Record<string, unknown>>).map((it) => ({
          name: it.name as string,
          description: (it.description as string) ?? '',
          quantity: it.quantity as number,
          unit_price: it.unit_price as number,
          discount_pct: it.discount_pct as number,
          tax_rate: it.tax_rate as number,
          line_total: it.line_total as number,
        })),
      });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${String(quotation.number).replace(/[^\w.-]/g, '_')}.pdf"`);
      doc.pipe(res);
      doc.end();
    } catch (err) {
      console.error('[pdf] generation failed:', err instanceof Error ? err.message : err);
      throw badRequest('Could not generate the PDF right now. Please try again.');
    }
  })
);
