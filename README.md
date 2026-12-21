# VyaparFollow — AI Follow-Up Assistant for Indian Small Businesses

> **“Har enquiry ka follow-up. Koi customer miss nahi.”**

VyaparFollow helps Indian wholesalers, traders, manufacturers and service businesses track every
customer enquiry, know which leads are **HOT**, create professional GST-ready quotations, and
**never forget a follow-up**.

It is a complete, working full-stack SaaS MVP — not a mockup. Every button performs a real action,
every number comes from the database.

---

## What's inside

| Area | Details |
| --- | --- |
| **Frontend** | React 18 + TypeScript + Vite + Tailwind CSS + lucide-react |
| **Backend** | Node.js + Express (TypeScript), REST API under `/api` |
| **Database** | SQLite via Node's built-in `node:sqlite` — zero native dependencies |
| **Auth** | Email/password, bcrypt hashing, JWT bearer sessions |
| **PDF** | Server-side PDFKit quotations (GSTIN, ₹ symbol, amount in words) |
| **AI** | Provider abstraction + deterministic demo AI fallback |

### Feature checklist

- **Auth & onboarding** — register, login, logout, 4-step business onboarding, password change
- **Dashboard** — KPIs (total leads, hot leads, follow-ups due, open quotations, pipeline value),
  today's follow-ups, hot leads with AI recommendations, recent activity feed
- **Leads** — search / filter / sort / pagination, add, edit, archive + restore, status changes,
  follow-up scheduling, full detail page with activity timeline
- **AI analysis** — HOT / WARM / COLD classification with score, reason, recommended action,
  suggested follow-up date; three WhatsApp-style follow-up messages (Hindi / English / Hinglish)
  with copy, regenerate and edit. The AI never auto-sends anything.
- **Follow-ups** — Overdue / Today / Tomorrow / Upcoming workspace with complete + reschedule
- **Quotations** — multi-line-item builder with discount % and GST %, automatic totals,
  live preview, professional downloadable PDF, statuses (Draft / Sent / Accepted / Rejected / Expired),
  auto-numbering (QT-2026-0001…)
- **Customers** — auto-grouped by phone, per-customer leads / quotations / interaction timeline
- **Analytics** — conversion rate, won/lost, pipeline, average deal value, follow-up completion rate,
  leads by status, leads by source, monthly won value
- **Global search** — customers, leads and quotation numbers from the top bar
- **Polish** — empty states, toasts, confirmation dialogs, skeleton loaders, mobile bottom nav,
  tables become cards on small screens, landing page + pricing + placeholder checkout

---

## Quick start

**Requirement:** Node.js **22.13+** (uses the built-in `node:sqlite` module; no compiler needed).

```bash
# 1. Install everything (root installs both workspaces)
npm install

# 2. Configure (optional — sensible defaults exist)
cp .env.example .env

# 3. Run in development (API on :3001, web on :5173)
npm run dev
```

Open **http://localhost:5173**.

### Demo credentials

With demo mode on (default), a seeded business is created on first run:

| | |
| --- | --- |
| **Business** | Sharma Industrial Supplies (Delhi) |
| **Email** | `demo@vyaparfollow.in` |
| **Password** | `demo1234` |

Or click **“See Demo”** on the landing page — it prefills the login form.
The demo business has 13 realistic leads (HOT/WARM/COLD mix), overdue/today/upcoming follow-ups,
6 quotations, customers and a believable activity history. On the landing page you can also use
**Start Free** to register a brand-new account and go through onboarding.

---

## Environment variables

Copy `.env.example` to `.env` (the server loads it via dotenv in both dev and production).

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | API port |
| `NODE_ENV` | `development` | `production` enables static serving of `web/dist` |
| `JWT_SECRET` | dev fallback (⚠️ insecure) | **Set a long random string in production** |
| `JWT_EXPIRES_IN` | `7d` | Session token lifetime |
| `DATABASE_URL` | `sqlite://server/data/vyaparfollow.db` | SQLite file location |
| `DEMO_MODE` | `true` | Seeds demo data + uses demo AI when no key is set |
| `AI_API_KEY` | *(empty)* | API key for any OpenAI-compatible provider |
| `AI_MODEL` | `gpt-4o-mini` | Model name |
| `AI_BASE_URL` | `https://api.openai.com/v1` | Provider base URL |

Generate a production secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

## AI provider configuration

All AI prompts live centrally in `server/src/services/ai/prompt.ts`. The provider interface is in
`server/src/services/ai/types.ts` — swapping providers means implementing `analyzeLead()` and
exporting it from `server/src/services/ai/index.ts`.

**How selection works** (`server/src/services/ai/index.ts`):

- `AI_API_KEY` **set** → real provider (any OpenAI-compatible chat-completions API)
- `AI_API_KEY` **empty** → built-in **deterministic demo AI** that scores explicit signals in the
  enquiry (stated budget, quantity, “final price / GST / delivery / urgent” keywords, source) and
  composes messages only from the user's own data. The UI labels these responses **“demo AI”**.

**Provider examples:**

```bash
# OpenAI
AI_API_KEY=sk-...  AI_MODEL=gpt-4o-mini  AI_BASE_URL=https://api.openai.com/v1

# Groq
AI_API_KEY=gsk_...  AI_MODEL=llama-3.3-70b-versatile  AI_BASE_URL=https://api.groq.com/openai/v1

# OpenRouter
AI_API_KEY=sk-or-...  AI_MODEL=openai/gpt-4o-mini  AI_BASE_URL=https://openrouter.ai/api/v1
```

**Reliability rule:** if the AI call fails (bad key, timeout, rate limit), the request automatically
falls back to the demo provider and the rest of the app keeps working — a broken AI never breaks a
lead save, a quotation or a follow-up.

The AI is deliberately prompt-constrained to **never invent facts** — it classifies only on the
information the business owner entered and drafts messages without invented prices or promises.

## Demo mode

- `DEMO_MODE=true` (default) seeds Sharma Industrial Supplies + demo user **only when the database
  is empty**, and labels mock AI output as demo.
- `DEMO_MODE=false` gives every new registration a clean, empty workspace (empty states everywhere).
- Re-seed / refresh the demo data at any time:

```bash
npm run seed        # creates demo data if missing
npm run seed -- --force   # wipes the demo business and reseeds with fresh dates
```

## Running

```bash
# Development (hot reload both sides)
npm run dev               # API :3001 (tsx watch) + web :5173 (Vite)

# Typecheck everything
npm run typecheck

# Production build (server -> server/dist, web -> web/dist)
npm run build

# Production run — serves API + built frontend from one process on :3001
NODE_ENV=production PORT=3001 JWT_SECRET=<long-random> DEMO_MODE=false npm start
```

## Database schema & migrations

Schema lives in `server/src/db/schema.ts` (SQLite DDL):

```
users ──1:1── businesses
businesses ──1:N── customers ──1:N── leads
leads ──1:N── followups          leads ──1:N── activities
leads ──1:N── quotations ──1:N── quotation_items
```

- Timestamps (`created_at` / `updated_at` ISO strings) on every table
- Indexes on `phone`, `business_id`, `customer_id`, lead `status`, `followup_date`, quotation status
- Migrations: a `schema_version` table + ordered blocks in `runMigrations()` — new migrations append
  as `if (current < 2) { … }`. No external migration tool needed.
- **PostgreSQL:** the data layer is isolated in `server/src/db/connection.ts` (three call sites:
  `getDb`, `tx`, `val`). Swapping in Postgres means replacing that one file (e.g. with `pg`) and
  changing `?` placeholders to `$n` — all queries are already parameterised.

## Security

- bcrypt password hashing (10 rounds); generic login errors (no user enumeration)
- JWT bearer auth; **every query scoped by `business_id`** from the verified token — one user can
  never read another's leads, customers or quotations (covered by automated tests)
- zod input validation on every route; parameterised SQL everywhere (no string-built queries)
- helmet security headers; JSON body limit; React escapes all rendered data (XSS-safe)
- In-memory rate limiting: `/api/ai/*` (20/min per business), login attempts (15/15min per IP)
- Secrets only via environment variables — never in frontend code

## Deployment

Any Node 22+ host works (Render, Railway, Fly.io, a VPS with systemd, Docker):

1. `npm ci && npm run build`
2. Set env: `NODE_ENV=production`, `JWT_SECRET`, `PORT`, `DEMO_MODE=false`, `DATABASE_URL=sqlite:///data/app.db`,
   and optionally the `AI_*` variables.
3. Start: `npm start` (single process serves the API **and** the built frontend).
4. Mount a persistent volume at the SQLite path and back that file up (WAL mode is enabled).
5. Put HTTPS in front (Caddy/Nginx or your platform's TLS). SPA + API are same-origin, so no CORS
   setup is needed.

The first run creates + migrates the database automatically. For higher scale, move to Postgres
(see above) and put the AI provider behind a queue.

## API overview

```
POST /api/auth/register        POST /api/auth/login        GET /api/auth/me
PUT  /api/auth/password        POST /api/auth/logout

GET/POST /api/leads            GET/PUT/DELETE /api/leads/:id
POST /api/leads/:id/analyze    POST /api/leads/:id/followup

POST /api/ai/analyze-lead      POST /api/ai/generate-followup   GET /api/ai/status

GET  /api/followups?grouped=1  PUT /api/followups/:id           POST /api/followups/:id/complete
POST /api/followups

GET  /api/customers            GET/PUT /api/customers/:id

GET/POST /api/quotations       GET/PUT/DELETE /api/quotations/:id
GET  /api/quotations/:id/pdf

GET  /api/analytics/dashboard  GET /api/analytics               GET /api/search?q=
PUT  /api/business             GET /api/health · /api/meta
```

## Project layout

```
vyapaar/
├── server/                  # Express API (TypeScript)
│   ├── src/
│   │   ├── config.ts        # env parsing, IST date helpers
│   │   ├── db/              # connection (node:sqlite), schema+migrations, demo seed
│   │   ├── middleware/      # auth (JWT), rate limiting, central error handler
│   │   ├── routes/          # auth, leads, ai, followups, customers, quotations,
│   │   │                    # analytics, search, business settings
│   │   ├── services/
│   │   │   ├── ai/          # provider abstraction, prompts, demo + OpenAI-compatible
│   │   │   ├── pdf.ts       # PDFKit quotation generator
│   │   │   └── activity.ts  # activity feed helper
│   │   └── util/            # INR formatting, amount-in-words, serializers
│   └── data/                # SQLite database (gitignored)
└── web/                     # React SPA (TypeScript + Tailwind)
    └── src/
        ├── api/             # typed fetch client + payload types
        ├── components/      # ui primitives, modal, layout (sidebar/topbar/bottom-nav)
        ├── context/         # AuthContext, ToastContext
        ├── lib/             # formatting, badge/tone maps
        └── pages/           # Landing, Pricing, Checkout, Auth, Onboarding, Dashboard,
                             # Leads, LeadForm, LeadDetail, FollowUps, Quotations,
                             # QuotationBuilder, QuotationDetail, Customers,
                             # CustomerDetail, Analytics, Settings, Static, NotFound
```

## Tested flows (all verified end-to-end against the running app)

register · login · logout · onboarding · create lead (auto AI analysis) · edit lead ·
archive/restore lead · re-run AI analysis · generate follow-up (3 languages) · copy message ·
change lead status · mark won/lost · create quotation from lead · multiple line items ·
discount + GST totals · status transitions (draft→sent→accepted) · PDF download · customers list +
detail · complete follow-up · reschedule follow-up · dashboard KPIs · analytics · global search ·
cross-user data isolation · validation errors · duplicate email · wrong password · rate limiting.

## Explicitly out of scope (extension points are in place)

- Automatic WhatsApp sending / WhatsApp Business API — messages are copy-to-send by design
  (`web/src/pages/LeadDetail.tsx` is the integration point)
- IndiaMART / marketplace API import — `source` field + lead API are the seam
- Payment processing — `/checkout` is a clearly-labelled placeholder; no fake payments
- Multi-user teams & roles, AI voice calling, complex CRM automation

See `server/src/services/ai/index.ts` (provider swap), `server/src/services/pdf.ts` (PDF service)
and the `activities` table (audit trail) for clean integration seams.

---

Built as a portfolio-grade MVP: small enough to read in an afternoon, real enough to demo to a
paying customer.
