import { getDb } from './connection.js';

/**
 * Schema for VyaparFollow MVP (SQLite).
 * `schema_version` lets us run incremental migrations later without a heavy
 * migration framework — see runMigrations().
 */
const SCHEMA_VERSION = 1;

const DDL = /* sql */ `
CREATE TABLE IF NOT EXISTS users (
  id            TEXT PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  name          TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS businesses (
  id                      TEXT PRIMARY KEY,
  user_id                 TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name                    TEXT NOT NULL DEFAULT '',
  owner_name              TEXT NOT NULL DEFAULT '',
  phone                   TEXT NOT NULL DEFAULT '',
  email                   TEXT NOT NULL DEFAULT '',
  address                 TEXT NOT NULL DEFAULT '',
  gstin                   TEXT NOT NULL DEFAULT '',
  logo                    TEXT NOT NULL DEFAULT '',
  industry                TEXT NOT NULL DEFAULT '',
  contact_channels        TEXT NOT NULL DEFAULT '["WhatsApp","Phone"]',
  onboarded               INTEGER NOT NULL DEFAULT 0,
  default_tax_rate        REAL NOT NULL DEFAULT 18,
  payment_terms           TEXT NOT NULL DEFAULT '',
  quotation_validity_days INTEGER NOT NULL DEFAULT 15,
  terms_text              TEXT NOT NULL DEFAULT '',
  ai_language             TEXT NOT NULL DEFAULT 'hinglish' CHECK (ai_language IN ('hindi','english','hinglish')),
  created_at              TEXT NOT NULL,
  updated_at              TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS customers (
  id          TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL,
  email       TEXT NOT NULL DEFAULT '',
  company     TEXT NOT NULL DEFAULT '',
  notes       TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_customers_business_phone ON customers(business_id, phone);
CREATE INDEX IF NOT EXISTS idx_customers_business_name  ON customers(business_id, name);

CREATE TABLE IF NOT EXISTS leads (
  id                  TEXT PRIMARY KEY,
  business_id         TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  customer_id         TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  product             TEXT NOT NULL,
  quantity            TEXT NOT NULL DEFAULT '',
  estimated_value     REAL NOT NULL DEFAULT 0,
  source              TEXT NOT NULL DEFAULT 'Other',
  notes               TEXT NOT NULL DEFAULT '',
  status              TEXT NOT NULL DEFAULT 'NEW'
                      CHECK (status IN ('NEW','CONTACTED','QUOTATION_SENT','FOLLOW_UP_DUE','WON','LOST')),
  priority            TEXT CHECK (priority IN ('HOT','WARM','COLD')),
  ai_score            INTEGER,
  ai_reason           TEXT NOT NULL DEFAULT '',
  ai_recommended_action TEXT NOT NULL DEFAULT '',
  ai_followup_days    INTEGER,
  ai_messages         TEXT,
  ai_analyzed_at      TEXT,
  ai_is_demo          INTEGER NOT NULL DEFAULT 0,
  followup_date       TEXT,
  last_contacted_at   TEXT,
  archived            INTEGER NOT NULL DEFAULT 0,
  won_at              TEXT,
  lost_at             TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_leads_business   ON leads(business_id);
CREATE INDEX IF NOT EXISTS idx_leads_status     ON leads(business_id, status);
CREATE INDEX IF NOT EXISTS idx_leads_followup   ON leads(business_id, followup_date);
CREATE INDEX IF NOT EXISTS idx_leads_customer   ON leads(customer_id);
CREATE INDEX IF NOT EXISTS idx_leads_priority   ON leads(business_id, priority);

CREATE TABLE IF NOT EXISTS followups (
  id          TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  lead_id     TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  due_date    TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done')),
  note        TEXT NOT NULL DEFAULT '',
  done_at     TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_followups_due     ON followups(business_id, status, due_date);
CREATE INDEX IF NOT EXISTS idx_followups_lead    ON followups(lead_id);

CREATE TABLE IF NOT EXISTS quotations (
  id              TEXT PRIMARY KEY,
  business_id     TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  lead_id         TEXT REFERENCES leads(id) ON DELETE SET NULL,
  customer_id     TEXT REFERENCES customers(id) ON DELETE SET NULL,
  number          TEXT NOT NULL,
  date            TEXT NOT NULL,
  valid_until     TEXT NOT NULL,
  status          TEXT NOT NULL DEFAULT 'DRAFT'
                  CHECK (status IN ('DRAFT','SENT','ACCEPTED','REJECTED','EXPIRED')),
  subtotal        REAL NOT NULL DEFAULT 0,
  discount_total  REAL NOT NULL DEFAULT 0,
  tax_total       REAL NOT NULL DEFAULT 0,
  grand_total     REAL NOT NULL DEFAULT 0,
  terms           TEXT NOT NULL DEFAULT '',
  payment_details TEXT NOT NULL DEFAULT '',
  notes           TEXT NOT NULL DEFAULT '',
  sent_at         TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_quotations_business ON quotations(business_id, status);
CREATE INDEX IF NOT EXISTS idx_quotations_lead     ON quotations(lead_id);
CREATE INDEX IF NOT EXISTS idx_quotations_customer ON quotations(customer_id);

CREATE TABLE IF NOT EXISTS quotation_items (
  id           TEXT PRIMARY KEY,
  quotation_id TEXT NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
  position     INTEGER NOT NULL DEFAULT 0,
  name         TEXT NOT NULL,
  description  TEXT NOT NULL DEFAULT '',
  quantity     REAL NOT NULL DEFAULT 1,
  unit_price   REAL NOT NULL DEFAULT 0,
  discount_pct REAL NOT NULL DEFAULT 0,
  tax_rate     REAL NOT NULL DEFAULT 0,
  line_total   REAL NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_quotation_items_quotation ON quotation_items(quotation_id);

CREATE TABLE IF NOT EXISTS activities (
  id          TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  lead_id     TEXT REFERENCES leads(id) ON DELETE CASCADE,
  customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
  type        TEXT NOT NULL,
  message     TEXT NOT NULL,
  meta        TEXT NOT NULL DEFAULT '{}',
  created_at  TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activities_business ON activities(business_id, created_at);
CREATE INDEX IF NOT EXISTS idx_activities_lead     ON activities(lead_id);
CREATE INDEX IF NOT EXISTS idx_activities_customer ON activities(customer_id);

CREATE TABLE IF NOT EXISTS schema_version (
  version INTEGER NOT NULL
);
`;

export function runMigrations(): void {
  const db = getDb();
  db.exec(DDL);

  const row = db.prepare('SELECT version FROM schema_version LIMIT 1').get() as { version: number } | undefined;
  const current = row?.version ?? 0;

  if (current < 1) {
    // v1: initial schema (created above). Future migrations append here as
    // `if (current < 2) { ... }` blocks.
    db.prepare('INSERT INTO schema_version (version) VALUES (?)').run(SCHEMA_VERSION);
  }
}
