import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import helmet from 'helmet';
import { config, SERVER_ROOT } from './config.js';
import { runMigrations } from './db/schema.js';
import { seedDemoData } from './db/seed.js';
import { errorHandler, notFoundHandler } from './middleware/errors.js';
import { authRouter } from './routes/auth.js';
import { businessRouter } from './routes/business.js';
import { leadsRouter, LEAD_SOURCES } from './routes/leads.js';
import { aiRouter } from './routes/ai.js';
import { followupsRouter } from './routes/followups.js';
import { customersRouter } from './routes/customers.js';
import { quotationsRouter } from './routes/quotations.js';
import { analyticsRouter } from './routes/analytics.js';
import { searchRouter } from './routes/search.js';

// ── Startup: migrate + seed ────────────────────────────────────────────────
runMigrations();
if (config.demoMode) seedDemoData();

const app = express();
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
// Quotation payloads can be large; the PDF logo is transferred via JSON as a data URL.
app.use(express.json({ limit: '1mb' }));

// ── API routes ─────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'vyaparfollow-api', time: new Date().toISOString() });
});
app.get('/api/meta', (_req, res) => {
  res.json({
    lead_sources: LEAD_SOURCES,
    demo_mode: config.demoMode,
  });
});

app.use('/api/auth', authRouter);
app.use('/api/business', businessRouter);
app.use('/api/leads', leadsRouter);
app.use('/api/ai', aiRouter);
app.use('/api/followups', followupsRouter);
app.use('/api/customers', customersRouter);
app.use('/api/quotations', quotationsRouter);
app.use('/api/analytics', analyticsRouter);
app.use('/api/search', searchRouter);

// ── Static frontend (production: server serves the built web app) ─────────
const webDist = path.resolve(SERVER_ROOT, '..', 'web', 'dist');
if (fs.existsSync(path.join(webDist, 'index.html'))) {
  app.use(express.static(webDist));
  // SPA fallback — everything that is not an API route serves the app shell.
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

app.use('/api', notFoundHandler);
app.use(errorHandler);

app.listen(config.port, '0.0.0.0', () => {
  console.log(`\n⚡ VyaparFollow API listening on http://localhost:${config.port}`);
  console.log(`   Mode: ${config.env} | Demo mode: ${config.demoMode ? 'ON' : 'off'} | AI: ${config.ai.apiKey ? config.ai.model : 'demo provider'}`);
  if (config.jwtSecret.startsWith('dev-only')) {
    console.log('   ⚠️  Using an insecure development JWT secret — set JWT_SECRET in .env');
  }
});
