import express from 'express';
import { getDb } from '../db/connection.js';
import { asyncHandler } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { istToday } from '../config.js';
import { daysFromToday } from '../config.js';

export const analyticsRouter = express.Router();
analyticsRouter.use(requireAuth);

const OPEN_STATUSES = "('NEW','CONTACTED','QUOTATION_SENT','FOLLOW_UP_DUE')";

// ── GET /api/analytics/dashboard ───────────────────────────────────────────
analyticsRouter.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const db = getDb();
    const today = istToday();

    const one = (sql: string, ...params: unknown[]): number => (db.prepare(sql).get(...params) as { n: number }).n;

    const totalLeads = one("SELECT COUNT(*) AS n FROM leads WHERE business_id = ? AND archived = 0", biz.id);
    const hotLeads = one(
      `SELECT COUNT(*) AS n FROM leads WHERE business_id = ? AND archived = 0 AND priority = 'HOT' AND status NOT IN ('WON','LOST')`,
      biz.id
    );
    const followupsDue = one(
      `SELECT COUNT(*) AS n FROM followups f JOIN leads l ON l.id = f.lead_id
       WHERE f.business_id = ? AND f.status = 'pending' AND l.archived = 0 AND f.due_date <= ?`,
      biz.id,
      today
    );
    const openQuotations = one(
      "SELECT COUNT(*) AS n FROM quotations WHERE business_id = ? AND status IN ('DRAFT','SENT')",
      biz.id
    );
    const pipelineValue = one(
      `SELECT COALESCE(SUM(estimated_value), 0) AS n FROM leads WHERE business_id = ? AND archived = 0 AND status IN ${OPEN_STATUSES}`,
      biz.id
    );
    const wonValue = one(
      `SELECT COALESCE(SUM(estimated_value), 0) AS n FROM leads WHERE business_id = ? AND status = 'WON'`,
      biz.id
    );

    const todayFollowups = (
      db
        .prepare(
          `SELECT f.*, l.product, l.estimated_value, l.priority AS lead_priority, l.status AS lead_status, l.ai_recommended_action,
                  c.name AS customer_name, c.phone AS customer_phone
           FROM followups f
           JOIN leads l ON l.id = f.lead_id
           JOIN customers c ON c.id = l.customer_id
           WHERE f.business_id = ? AND f.status = 'pending' AND l.archived = 0 AND f.due_date <= ?
           ORDER BY f.due_date ASC LIMIT 20`
        )
        .all(biz.id, today) as unknown as Array<Record<string, unknown>>
    ).map((row) => {
      const diff = daysFromToday(row.due_date as string);
      return {
        id: row.id as string,
        lead_id: row.lead_id as string,
        due_date: row.due_date as string,
        overdue_days: diff < 0 ? Math.abs(diff) : 0,
        customer_name: row.customer_name as string,
        product: row.product as string,
        estimated_value: row.estimated_value as number,
        priority: (row.lead_priority as string) ?? null,
        ai_recommended_action: (row.ai_recommended_action as string) ?? '',
      };
    });

    const hotLeadRows = (
      db
        .prepare(
          `SELECT l.*, c.name AS customer_name, c.phone AS customer_phone
           FROM leads l JOIN customers c ON c.id = l.customer_id
           WHERE l.business_id = ? AND l.archived = 0 AND l.priority = 'HOT' AND l.status NOT IN ('WON','LOST')
           ORDER BY l.estimated_value DESC, l.created_at DESC LIMIT 5`
        )
        .all(biz.id) as unknown as Array<Record<string, unknown>>
    ).map((r) => ({
      id: r.id as string,
      customer_name: r.customer_name as string,
      product: r.product as string,
      estimated_value: r.estimated_value as number,
      ai_recommended_action: (r.ai_recommended_action as string) ?? '',
      status: r.status as string,
      followup_date: (r.followup_date as string) ?? null,
    }));

    const recentActivity = db
      .prepare(
        `SELECT a.id, a.type, a.message, a.created_at, l.id AS lead_id, c.id AS customer_id, c.name AS customer_name
         FROM activities a
         LEFT JOIN leads l ON l.id = a.lead_id
         LEFT JOIN customers c ON c.id = a.customer_id
         WHERE a.business_id = ?
         ORDER BY a.created_at DESC LIMIT 12`
      )
      .all(biz.id);

    res.json({
      kpis: {
        total_leads: totalLeads,
        hot_leads: hotLeads,
        followups_due: followupsDue,
        open_quotations: openQuotations,
        pipeline_value: pipelineValue,
        won_value: wonValue,
      },
      today_followups: todayFollowups,
      hot_leads: hotLeadRows,
      recent_activity: recentActivity,
      generated_at: new Date().toISOString(),
    });
  })
);

// ── GET /api/analytics ─────────────────────────────────────────────────────
analyticsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const biz = req.business!;
    const db = getDb();
    const one = (sql: string, ...params: unknown[]): number => (db.prepare(sql).get(...params) as { n: number }).n;

    const totalLeads = one('SELECT COUNT(*) AS n FROM leads WHERE business_id = ? AND archived = 0', biz.id);
    const wonDeals = one("SELECT COUNT(*) AS n FROM leads WHERE business_id = ? AND status = 'WON'", biz.id);
    const lostDeals = one("SELECT COUNT(*) AS n FROM leads WHERE business_id = ? AND status = 'LOST'", biz.id);
    const wonValue = one("SELECT COALESCE(SUM(estimated_value),0) AS n FROM leads WHERE business_id = ? AND status = 'WON'", biz.id);
    const openValue = one(
      `SELECT COALESCE(SUM(estimated_value),0) AS n FROM leads WHERE business_id = ? AND archived = 0 AND status IN ${OPEN_STATUSES}`,
      biz.id
    );

    const followupsTotal = one('SELECT COUNT(*) AS n FROM followups WHERE business_id = ?', biz.id);
    const followupsDone = one("SELECT COUNT(*) AS n FROM followups WHERE business_id = ? AND status = 'done'", biz.id);

    const byStatus = (
      db
        .prepare(`SELECT status, COUNT(*) AS count, COALESCE(SUM(estimated_value),0) AS value FROM leads WHERE business_id = ? AND archived = 0 GROUP BY status`)
        .all(biz.id) as unknown as Array<{ status: string; count: number; value: number }>
    );
    const bySource = (
      db
        .prepare(`SELECT source, COUNT(*) AS count, COALESCE(SUM(estimated_value),0) AS value FROM leads WHERE business_id = ? AND archived = 0 GROUP BY source ORDER BY count DESC`)
        .all(biz.id) as unknown as Array<{ source: string; count: number; value: number }>
    );

    // Last 6 months of won value (SQLite strftime works on ISO timestamps).
    const monthlyWon = (
      db
        .prepare(
          `SELECT strftime('%Y-%m', won_at) AS month, COUNT(*) AS count, COALESCE(SUM(estimated_value),0) AS value
           FROM leads WHERE business_id = ? AND status = 'WON' AND won_at >= date('now', '-6 months')
           GROUP BY month ORDER BY month ASC`
        )
        .all(biz.id) as unknown as Array<{ month: string; count: number; value: number }>
    );

    res.json({
      conversion_rate: totalLeads > 0 ? Math.round((wonDeals / totalLeads) * 100) : 0,
      won_deals: wonDeals,
      lost_deals: lostDeals,
      pipeline_value: openValue,
      avg_deal_value: wonDeals > 0 ? Math.round(wonValue / wonDeals) : 0,
      followup_completion_rate: followupsTotal > 0 ? Math.round((followupsDone / followupsTotal) * 100) : 0,
      leads_by_status: byStatus,
      leads_by_source: bySource,
      monthly_won: monthlyWon,
    });
  })
);
