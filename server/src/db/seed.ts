import bcrypt from 'bcryptjs';
import { addDays, istToday, newId } from '../config.js';
import { getDb, tx } from './connection.js';
import { analyzeLeadSync } from '../services/ai/demoProvider.js';

export const DEMO_EMAIL = 'demo@vyaparfollow.in';
export const DEMO_PASSWORD = 'demo1234';

/** ISO timestamp `days` ago at a fixed IST-ish clock time (for believable activity feeds). */
const ago = (days: number, hour = 10, minute = 30): string => {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  d.setUTCHours(hour - 5, minute - 30, 0, 0);
  return d.toISOString();
};

/** Date string (YYYY-MM-DD) offset from today (IST). */
const d = (offset: number): string => addDays(istToday(), offset);

const DEFAULT_TERMS = `1. Prices are inclusive of GST as mentioned.
2. Delivery within 5-7 working days from order confirmation.
3. Payment terms: 50% advance with order, balance before dispatch.
4. Goods once sold will not be taken back.
5. Subject to Delhi jurisdiction.`;

const DEFAULT_PAYMENT = `Bank: Sharma Industrial Supplies
A/C No: 501200xxxx8891, IFSC: HDFC0000123 (Gandhi Nagar Branch)
UPI: sharmaindustrial@hdfcbank`;

interface SeedLead {
  name: string;
  company: string;
  phone: string;
  product: string;
  quantity: string;
  value: number;
  source: string;
  status: string;
  followup: number | null; // days from today
  notes: string;
  createdDaysAgo: number;
}

const SEED_LEADS: SeedLead[] = [
  { name: 'Amit Sharma', company: '', phone: '98110 22334', product: 'Industrial LED Lights (150W)', quantity: '500 pcs', value: 120000, source: 'IndiaMART', status: 'QUOTATION_SENT', followup: 0, notes: 'Asked for final price and delivery time.', createdDaysAgo: 9 },
  { name: 'Rajesh Kumar', company: 'Rajesh Traders', phone: '98110 44556', product: 'Modular Switches (8-module)', quantity: '200 pcs', value: 38000, source: 'WhatsApp', status: 'FOLLOW_UP_DUE', followup: -2, notes: 'Wants GST invoice on shop name. Visited the shop last week.', createdDaysAgo: 12 },
  { name: 'Meena Agarwal', company: 'Meena Electricals', phone: '98110 55667', product: 'Industrial Exhaust Fans (24 inch)', quantity: '25 units', value: 95000, source: 'IndiaMART', status: 'NEW', followup: 1, notes: 'Just checking rates for now, may order next month.', createdDaysAgo: 1 },
  { name: 'Suresh Gupta', company: 'Gupta Packaging', phone: '98110 66778', product: 'Corrugated Packaging Boxes (5-ply)', quantity: '5,000 pcs', value: 28000, source: 'Referral', status: 'QUOTATION_SENT', followup: 3, notes: 'Referred by Gupta Traders. Needs samples first.', createdDaysAgo: 6 },
  { name: 'Anil Verma', company: 'Verma Office Systems', phone: '98110 77889', product: 'Ergonomic Office Chairs', quantity: '40 units', value: 240000, source: 'Website', status: 'QUOTATION_SENT', followup: 0, notes: 'Renovating new office. Asked for catalogue and bulk discount.', createdDaysAgo: 2 },
  { name: 'Imran Khan', company: 'Khan Safety Solutions', phone: '98110 88990', product: 'Industrial Safety Helmets (ISI)', quantity: '100 pcs', value: 18500, source: 'Phone', status: 'CONTACTED', followup: 5, notes: 'Needed ISI marked helmets for site workers.', createdDaysAgo: 4 },
  { name: 'Deepak Jain', company: 'Deepak Traders', phone: '98110 99001', product: 'Copper Wire (1.5 sq mm, 90m roll)', quantity: '5 rolls', value: 175000, source: 'IndiaMART', status: 'WON', followup: null, notes: 'Order confirmed and delivered to godown.', createdDaysAgo: 14 },
  { name: 'Priya Nair', company: 'Shree Agro Foods', phone: '98111 00112', product: 'Food-Grade Packaging Film', quantity: '2,000 pcs', value: 45000, source: 'Instagram', status: 'LOST', followup: null, notes: 'Only asking for now. Budget did not match.', createdDaysAgo: 10 },
  { name: 'Sanjay Malhotra', company: 'Malhotra Hardware', phone: '98111 12233', product: 'LED Bulbs (9W, DOB)', quantity: '1,000 pcs', value: 90000, source: 'WhatsApp', status: 'CONTACTED', followup: 7, notes: 'Just checking rates with other vendors.', createdDaysAgo: 5 },
  { name: 'Naveen Bansal', company: 'Bansal Cables', phone: '98111 23344', product: 'Copper Armoured Cable (4 sq mm)', quantity: '2 km', value: 320000, source: 'IndiaMART', status: 'NEW', followup: 0, notes: 'Tender requirement. Needs quotation with GST breakup.', createdDaysAgo: 1 },
  { name: 'Ramesh Chandra', company: 'OK Service Station', phone: '98111 34455', product: 'Hand Tool Kit (40-pc)', quantity: '', value: 6000, source: 'Walk-in', status: 'NEW', followup: 10, notes: 'Walked in for price list. Just checking for now.', createdDaysAgo: 3 },
  { name: 'Farah Ali', company: 'Bright Lights Co', phone: '98111 45566', product: 'LED Panel Lights (36W, square)', quantity: '300 pcs', value: 110000, source: 'Website', status: 'QUOTATION_SENT', followup: 2, notes: 'Interior project. Comparing two brands.', createdDaysAgo: 7 },
  { name: 'Vinod Kapoor', company: 'Kapoor Enterprises', phone: '98111 56677', product: 'MCB Distribution Boards (8-way)', quantity: '50 pcs', value: 25000, source: 'IndiaMART', status: 'CONTACTED', followup: 4, notes: 'Asked for ISI make only.', createdDaysAgo: 3 },
];

interface SeedQuotation {
  leadIndex: number; // index into SEED_LEADS
  number: string;
  status: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'REJECTED';
  createdDaysAgo: number;
  items: Array<{ name: string; description: string; quantity: number; unit_price: number; discount_pct: number; tax_rate: number }>;
}

const SEED_QUOTATIONS: SeedQuotation[] = [
  {
    leadIndex: 0, number: 'QT-2026-0001', status: 'SENT', createdDaysAgo: 5,
    items: [{ name: 'Industrial LED Light 150W', description: 'IP66 housing, 2-year warranty, cool white', quantity: 500, unit_price: 180, discount_pct: 5, tax_rate: 18 }],
  },
  {
    leadIndex: 1, number: 'QT-2026-0002', status: 'SENT', createdDaysAgo: 6,
    items: [{ name: 'Modular Switch 8-Module Box', description: 'ISI marked, white, with metal box', quantity: 200, unit_price: 165, discount_pct: 0, tax_rate: 18 }],
  },
  {
    leadIndex: 3, number: 'QT-2026-0003', status: 'DRAFT', createdDaysAgo: 2,
    items: [{ name: 'Corrugated Box 5-ply', description: 'Size 18x12x10 inch, kraft finish, printed', quantity: 5000, unit_price: 11, discount_pct: 0, tax_rate: 12 }],
  },
  {
    leadIndex: 4, number: 'QT-2026-0004', status: 'SENT', createdDaysAgo: 1,
    items: [{ name: 'Ergonomic Office Chair', description: 'Mesh back, adjustable lumbar, nylon base', quantity: 40, unit_price: 5200, discount_pct: 8, tax_rate: 18 }],
  },
  {
    leadIndex: 6, number: 'QT-2026-0005', status: 'ACCEPTED', createdDaysAgo: 8,
    items: [{ name: 'Copper Wire 1.5 sq mm (90m)', description: 'FR grade, 99.97% pure copper, ISI marked', quantity: 5, unit_price: 32000, discount_pct: 0, tax_rate: 18 }],
  },
  {
    leadIndex: 11, number: 'QT-2026-0006', status: 'REJECTED', createdDaysAgo: 4,
    items: [{ name: 'LED Panel Light 36W Square', description: 'Recessed, 4000K, aluminium frame', quantity: 300, unit_price: 320, discount_pct: 0, tax_rate: 18 }],
  },
];

const round2 = (n: number) => Math.round(n * 100) / 100;

export function seedDemoData(): void {
  const db = getDb();
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(DEMO_EMAIL);
  if (existing) return; // already seeded

  console.log('[seed] Creating demo business: Sharma Industrial Supplies');
  const userId = newId();
  const businessId = newId();

  tx(db, () => {
    db.prepare('INSERT INTO users (id, email, password_hash, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').run(
      userId, DEMO_EMAIL, bcrypt.hashSync(DEMO_PASSWORD, 10), 'Demo User', ago(20), ago(20)
    );
    db.prepare(
      `INSERT INTO businesses (id, user_id, name, owner_name, phone, email, address, gstin, industry,
                               contact_channels, onboarded, default_tax_rate, payment_terms, quotation_validity_days, terms_text, ai_language,
                               created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      businessId, userId,
      'Sharma Industrial Supplies', 'Ramesh Sharma', '+91 98110 10000', 'sales@sharmaindustrials.in',
      '42/3, Gandhi Nagar Industrial Area, Delhi - 110031', '07ABCDE1234F1Z5', 'Industrial Supplies',
      JSON.stringify(['WhatsApp', 'Phone', 'IndiaMART', 'Walk-in']),
      18, DEFAULT_PAYMENT, 15, DEFAULT_TERMS, 'hinglish',
      ago(20), ago(20)
    );

    const customerIds: string[] = [];
    const leadIds: string[] = [];

    SEED_LEADS.forEach((s, i) => {
      const customerId = newId();
      customerIds.push(customerId);
      db.prepare(
        'INSERT INTO customers (id, business_id, name, phone, company, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
      ).run(customerId, businessId, s.name, s.phone, s.company, ago(s.createdDaysAgo, 9), ago(s.createdDaysAgo, 9));

      // Run the same demo AI the app uses, so seeded analysis == regenerated analysis.
      const analysis = analyzeLeadSync({
        customerName: s.name,
        phone: s.phone,
        product: s.product,
        quantity: s.quantity || undefined,
        estimatedValue: s.value,
        source: s.source,
        notes: s.notes,
      });

      const leadId = newId();
      leadIds.push(leadId);
      const createdIso = ago(s.createdDaysAgo, 9, 15);
      const priority = s.status === 'LOST' ? 'COLD' : (analysis?.priority ?? 'WARM');
      const followupDate = s.followup === null ? null : d(s.followup);
      db.prepare(
        `INSERT INTO leads (id, business_id, customer_id, product, quantity, estimated_value, source, notes, status,
                            priority, ai_score, ai_reason, ai_recommended_action, ai_followup_days, ai_messages,
                            ai_analyzed_at, ai_is_demo, followup_date, last_contacted_at, archived, won_at, lost_at,
                            created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 0, ?, ?, ?, ?)`
      ).run(
        leadId, businessId, customerId, s.product, s.quantity, s.value, s.source, s.notes, s.status,
        priority, analysis?.score ?? null, analysis?.reason ?? '', analysis?.recommended_action ?? '',
        analysis?.recommended_followup_days ?? null, analysis ? JSON.stringify(analysis.messages) : null,
        ago(s.createdDaysAgo, 9, 16), followupDate,
        s.status === 'NEW' ? null : ago(Math.max(s.createdDaysAgo - 1, 0), 12),
        s.status === 'WON' ? ago(3, 15) : null,
        s.status === 'LOST' ? ago(6, 16) : null,
        createdIso, createdIso
      );

      // Pending follow-up rows for open leads with a follow-up date.
      if (followupDate && !['WON', 'LOST'].includes(s.status)) {
        db.prepare(
          "INSERT INTO followups (id, business_id, lead_id, due_date, status, note, created_at, updated_at) VALUES (?, ?, ?, ?, 'pending', ?, ?, ?)"
        ).run(newId(), businessId, leadId, followupDate, analysis?.recommended_action ?? '', createdIso, createdIso);
      }
      // A couple of completed follow-ups for a believable history.
      if (i === 6 || i === 7 || i === 1) {
        db.prepare(
          "INSERT INTO followups (id, business_id, lead_id, due_date, status, note, done_at, created_at, updated_at) VALUES (?, ?, ?, ?, 'done', ?, ?, ?, ?)"
        ).run(newId(), businessId, leadId, d(-(s.createdDaysAgo - 2)), 'Discussed requirements on call.', ago(Math.max(s.createdDaysAgo - 2, 0), 15), ago(s.createdDaysAgo - 3, 9), ago(Math.max(s.createdDaysAgo - 2, 0), 15));
      }

      db.prepare('INSERT INTO activities (id, business_id, lead_id, customer_id, type, message, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        newId(), businessId, leadId, customerId, 'lead_created',
        `New enquiry: ${s.name} — ${s.product}`,
        JSON.stringify({ source: s.source }), createdIso
      );
      if (analysis) {
        db.prepare('INSERT INTO activities (id, business_id, lead_id, customer_id, type, message, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          newId(), businessId, leadId, customerId, 'ai_analyzed',
          `AI classified this lead as ${analysis.priority} (demo AI): ${analysis.reason}`,
          JSON.stringify({ priority: analysis.priority, score: analysis.score }), ago(s.createdDaysAgo, 9, 16)
        );
      }
      if (followupDate && !['WON', 'LOST'].includes(s.status)) {
        db.prepare('INSERT INTO activities (id, business_id, lead_id, customer_id, type, message, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          newId(), businessId, leadId, customerId, 'followup_scheduled', `Follow-up scheduled for ${followupDate}`, '{}', ago(s.createdDaysAgo, 9, 17)
        );
      }
      if (s.status === 'WON') {
        db.prepare('INSERT INTO activities (id, business_id, lead_id, customer_id, type, message, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          newId(), businessId, leadId, customerId, 'followup_completed', 'Follow-up completed — Discussed requirements on call.', '{}', ago(4, 15)
        );
        db.prepare('INSERT INTO activities (id, business_id, lead_id, customer_id, type, message, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          newId(), businessId, leadId, customerId, 'lead_won', 'Status changed to Won 🎉', '{}', ago(3, 15)
        );
      }
      if (s.status === 'LOST') {
        db.prepare('INSERT INTO activities (id, business_id, lead_id, customer_id, type, message, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          newId(), businessId, leadId, customerId, 'lead_lost', 'Status changed to Lost — budget did not match', '{}', ago(6, 16)
        );
      }
      if (i === 1) {
        db.prepare('INSERT INTO activities (id, business_id, lead_id, customer_id, type, message, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          newId(), businessId, leadId, customerId, 'followup_rescheduled', `Follow-up moved to ${d(-2)}`, '{}', ago(3, 11)
        );
      }
    });

    SEED_QUOTATIONS.forEach((q) => {
      const lead = SEED_LEADS[q.leadIndex];
      const leadId = leadIds[q.leadIndex];
      const customerId = customerIds[q.leadIndex];
      const subtotal = round2(q.items.reduce((a, it) => a + it.quantity * it.unit_price, 0));
      const discount = round2(q.items.reduce((a, it) => a + (it.quantity * it.unit_price * it.discount_pct) / 100, 0));
      const tax = round2(q.items.reduce((a, it) => {
        const gross = it.quantity * it.unit_price;
        return a + ((gross - (gross * it.discount_pct) / 100) * it.tax_rate) / 100;
      }, 0));
      const grand = round2(subtotal - discount + tax);
      const createdIso = ago(q.createdDaysAgo, 12);
      const qid = newId();
      db.prepare(
        `INSERT INTO quotations (id, business_id, lead_id, customer_id, number, date, valid_until, status,
                                 subtotal, discount_total, tax_total, grand_total, terms, payment_details, notes, sent_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        qid, businessId, leadId, customerId, q.number, d(-q.createdDaysAgo), d(-q.createdDaysAgo + 15), q.status,
        subtotal, discount, tax, grand, DEFAULT_TERMS, DEFAULT_PAYMENT, '',
        ['SENT', 'ACCEPTED', 'REJECTED'].includes(q.status) ? ago(q.createdDaysAgo, 14) : null,
        createdIso, createdIso
      );
      q.items.forEach((it, idx) => {
        const gross = it.quantity * it.unit_price;
        const line = round2(gross - (gross * it.discount_pct) / 100 + ((gross - (gross * it.discount_pct) / 100) * it.tax_rate) / 100);
        db.prepare(
          'INSERT INTO quotation_items (id, quotation_id, position, name, description, quantity, unit_price, discount_pct, tax_rate, line_total) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run(newId(), qid, idx, it.name, it.description, it.quantity, it.unit_price, it.discount_pct, it.tax_rate, line);
      });
      db.prepare('INSERT INTO activities (id, business_id, lead_id, customer_id, type, message, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
        newId(), businessId, leadId, customerId, 'quotation_created', `Quotation ${q.number} created for ${lead.name}`, JSON.stringify({ quotation_id: qid }), createdIso
      );
      if (q.status === 'SENT') {
        db.prepare('INSERT INTO activities (id, business_id, lead_id, customer_id, type, message, meta, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
          newId(), businessId, leadId, customerId, 'quotation_sent', `Quotation ${q.number} sent to customer`, JSON.stringify({ quotation_id: qid }), ago(q.createdDaysAgo, 14)
        );
      }
    });
  });

  console.log(`[seed] Demo data ready. Login: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

/** Wipe demo user + data and reseed from scratch (used by `npm run seed -- --force`). */
export function reseedDemoData(): void {
  const db = getDb();
  db.prepare('DELETE FROM businesses WHERE user_id = (SELECT id FROM users WHERE email = ?)').run(DEMO_EMAIL);
  db.prepare('DELETE FROM users WHERE email = ?').run(DEMO_EMAIL);
  seedDemoData();
}
