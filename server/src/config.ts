import path from 'node:path';
import { fileURLToPath } from 'node:url';
import 'dotenv/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** Server root (server/), works in dev (src/) and prod (dist/). */
export const SERVER_ROOT = path.resolve(__dirname, '..');

const int = (v: string | undefined, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const config = {
  env: process.env.NODE_ENV ?? 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: int(process.env.PORT, 3001),

  jwtSecret: process.env.JWT_SECRET || 'dev-only-insecure-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  /** SQLite file path. Accepts `sqlite://server/data/x.db` or a bare path. */
  databaseFile: (() => {
    const raw = process.env.DATABASE_URL || `sqlite://${path.join(SERVER_ROOT, 'data', 'vyaparfollow.db')}`;
    const p = raw.replace(/^sqlite:\/\//, '');
    if (raw.startsWith('postgres://') || raw.startsWith('postgresql://')) {
      throw new Error(
        'PostgreSQL is not wired up in this MVP build. Set DATABASE_URL to a sqlite:// path (see README).'
      );
    }
    return path.isAbsolute(p) ? p : path.resolve(SERVER_ROOT, '..', p);
  })(),

  /** Demo mode: seed demo data + use deterministic AI when no key is set. */
  demoMode: (process.env.DEMO_MODE ?? 'true').toLowerCase() === 'true',

  ai: {
    apiKey: process.env.AI_API_KEY?.trim() || '',
    model: process.env.AI_MODEL?.trim() || 'gpt-4o-mini',
    baseUrl: (process.env.AI_BASE_URL?.trim() || 'https://api.openai.com/v1').replace(/\/$/, ''),
    timeoutMs: int(process.env.AI_TIMEOUT_MS, 20000),
  },
} as const;

/** Today's date (YYYY-MM-DD) in Indian Standard Time — the market this app serves. */
export function istToday(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

/** Offset in whole days between a YYYY-MM-DD date and today (IST). Negative = past. */
export function daysFromToday(date: string): number {
  const today = istToday();
  const a = Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)));
  const b = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
  return Math.round((b - a) / 86_400_000);
}

export function addDays(date: string, days: number): string {
  const t = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)));
  const d = new Date(t + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

export const nowIso = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();
