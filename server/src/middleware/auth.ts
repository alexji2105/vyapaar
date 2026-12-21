import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { getDb } from '../db/connection.js';
import { config } from '../config.js';
import { unauthorized } from './errors.js';

export interface AuthInfo {
  userId: string;
  businessId: string;
  email: string;
}

export interface BusinessRow {
  id: string;
  user_id: string;
  name: string;
  owner_name: string;
  phone: string;
  email: string;
  address: string;
  gstin: string;
  logo: string;
  industry: string;
  contact_channels: string;
  onboarded: number;
  default_tax_rate: number;
  payment_terms: string;
  quotation_validity_days: number;
  terms_text: string;
  ai_language: 'hindi' | 'english' | 'hinglish';
  created_at: string;
  updated_at: string;
}

export interface UserRow {
  id: string;
  email: string;
  name: string;
  created_at: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthInfo;
      business?: BusinessRow;
    }
  }
}

export function signToken(info: AuthInfo): string {
  return jwt.sign(info, config.jwtSecret, { expiresIn: config.jwtExpiresIn } as jwt.SignOptions);
}

/** Require a valid Bearer token; attaches req.auth and req.business. */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return next(unauthorized());
  try {
    const payload = jwt.verify(token, config.jwtSecret) as AuthInfo;
    if (!payload?.userId || !payload?.businessId) throw new Error('bad payload');
    const db = getDb();
    const business = db.prepare('SELECT * FROM businesses WHERE id = ? AND user_id = ?').get(payload.businessId, payload.userId) as BusinessRow | undefined;
    if (!business) return next(unauthorized('Your session is no longer valid. Please sign in again.'));
    req.auth = payload;
    req.business = business;
    next();
  } catch {
    next(unauthorized('Your session has expired. Please sign in again.'));
  }
}
