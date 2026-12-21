import type { NextFunction, Request, Response } from 'express';
import { tooMany } from './errors.js';

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

// Occasional cleanup so the map cannot grow unbounded.
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of buckets) if (bucket.resetAt < now) buckets.delete(key);
}, 60_000).unref();

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  message: string;
  /** Build the limiter key; defaults to client IP. */
  key?: (req: Request) => string;
}

/** Small in-memory sliding-window limiter — protects AI + auth endpoints. */
export function rateLimit(opts: RateLimitOptions) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${opts.key ? opts.key(req) : req.ip}:${(req.baseUrl + req.path).split('/').slice(0, 3).join('/')}`;
    const now = Date.now();
    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt < now) {
      buckets.set(key, { count: 1, resetAt: now + opts.windowMs });
      res.setHeader('X-RateLimit-Remaining', String(opts.max - 1));
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > opts.max) {
      const retrySec = Math.ceil((bucket.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(retrySec));
      next(tooMany(opts.message));
      return;
    }
    next();
  };
}

export const aiRateLimit = () =>
  rateLimit({
    windowMs: 60_000,
    max: 20,
    message: 'You are doing that a bit too fast. Please wait a moment and try again.',
    key: (req) => `ai:${req.auth?.businessId ?? req.ip}`,
  });

export const loginRateLimit = () =>
  rateLimit({
    windowMs: 15 * 60_000,
    max: 15,
    message: 'Too many sign-in attempts. Please try again in a few minutes.',
  });
