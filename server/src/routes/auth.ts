import bcrypt from 'bcryptjs';
import express from 'express';
import { z } from 'zod';
import { getDb } from '../db/connection.js';
import { newId, nowIso } from '../config.js';
import { ApiError, asyncHandler, conflict, badRequest } from '../middleware/errors.js';
import { requireAuth, signToken } from '../middleware/auth.js';
import { loginRateLimit } from '../middleware/rateLimit.js';

export const authRouter = express.Router();

const emailField = z.string().trim().toLowerCase().email('Enter a valid email address');
const passwordField = z.string().min(8, 'Password must be at least 8 characters');

const publicBusiness = (b: Record<string, unknown>) => ({
  id: b.id,
  name: b.name,
  owner_name: b.owner_name,
  phone: b.phone,
  email: b.email,
  address: b.address,
  gstin: b.gstin,
  logo: b.logo,
  industry: b.industry,
  contact_channels: JSON.parse((b.contact_channels as string) || '[]'),
  onboarded: Boolean(b.onboarded),
  default_tax_rate: b.default_tax_rate,
  payment_terms: b.payment_terms,
  quotation_validity_days: b.quotation_validity_days,
  terms_text: b.terms_text,
  ai_language: b.ai_language,
});

authRouter.post(
  '/register',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().trim().max(80).optional().default(''),
        email: emailField,
        password: passwordField,
      })
      .parse(req.body);

    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(body.email);
    if (existing) throw conflict('An account with this email already exists. Try signing in instead.');

    const now = nowIso();
    const userId = newId();
    const businessId = newId();
    const hash = await bcrypt.hash(body.password, 10);

    db.prepare(
      'INSERT INTO users (id, email, password_hash, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(userId, body.email, hash, body.name, now, now);
    // Business record is created now; onboarding fills in the details.
    db.prepare(
      `INSERT INTO businesses (id, user_id, name, owner_name, email, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(businessId, userId, body.name ? `${body.name}'s Business` : '', body.name, body.email, now, now);

    const token = signToken({ userId, businessId, email: body.email });
    res.status(201).json({ token, user: { id: userId, email: body.email, name: body.name } });
  })
);

authRouter.post(
  '/login',
  loginRateLimit(),
  asyncHandler(async (req, res) => {
    const body = z.object({ email: emailField, password: z.string().min(1, 'Enter your password') }).parse(req.body);
    const db = getDb();
    const user = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(body.email) as { id: string; email: string; password_hash: string; name: string } | undefined;
    // Same generic message either way — do not reveal which part was wrong.
    if (!user || !(await bcrypt.compare(body.password, user.password_hash))) {
      throw badRequest('Incorrect email or password. Please try again.');
    }
    const biz = db.prepare('SELECT id FROM businesses WHERE user_id = ?').get(user.id) as { id: string } | undefined;
    if (!biz) throw new ApiError(500, 'Account data is missing. Please contact support.');
    const token = signToken({ userId: user.id, businessId: biz.id, email: user.email });
    res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
  })
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const db = getDb();
    const user = db.prepare('SELECT id, email, name FROM users WHERE id = ?').get(req.auth!.userId) as
      | { id: string; email: string; name: string }
      | undefined;
    if (!user) throw new ApiError(401, 'Session expired. Please sign in again.');
    res.json({ user, business: publicBusiness(req.business as unknown as Record<string, unknown>) });
  })
);

authRouter.put(
  '/password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const body = z.object({ current_password: z.string().min(1), new_password: passwordField }).parse(req.body);
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth!.userId) as
      | { password_hash: string }
      | undefined;
    if (!user || !(await bcrypt.compare(body.current_password, user.password_hash))) {
      throw badRequest('Your current password is incorrect.');
    }
    const hash = await bcrypt.hash(body.new_password, 10);
    db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(hash, nowIso(), req.auth!.userId);
    res.json({ ok: true });
  })
);

authRouter.post('/logout', (_req, res) => {
  // JWT is stateless — the client discards it; endpoint exists for symmetry.
  res.json({ ok: true });
});

export { publicBusiness };
