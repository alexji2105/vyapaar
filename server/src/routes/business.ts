import express from 'express';
import { z } from 'zod';
import { nowIso } from '../config.js';
import { getDb } from '../db/connection.js';
import { asyncHandler, badRequest } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { publicBusiness } from './auth.js';

export const businessRouter = express.Router();
businessRouter.use(requireAuth);

const MAX_LOGO_BYTES = 300_000; // keep data URLs small enough for a DB row

businessRouter.put(
  '/',
  asyncHandler(async (req, res) => {
    const body = z
      .object({
        name: z.string().trim().max(120).optional(),
        owner_name: z.string().trim().max(120).optional(),
        phone: z.string().trim().max(20).optional(),
        email: z.string().trim().max(120).optional(),
        address: z.string().trim().max(400).optional(),
        gstin: z
          .string()
          .trim()
          .max(15)
          .regex(/^[0-9A-Za-z]*$/, 'GSTIN can only contain letters and numbers')
          .optional()
          .or(z.literal('')),
        logo: z.string().optional(),
        industry: z.string().trim().max(80).optional(),
        contact_channels: z.array(z.string().trim().max(40)).max(10).optional(),
        onboarded: z.boolean().optional(),
        default_tax_rate: z.coerce.number().min(0).max(50).optional(),
        payment_terms: z.string().trim().max(2000).optional(),
        quotation_validity_days: z.coerce.number().int().min(1).max(365).optional(),
        terms_text: z.string().trim().max(4000).optional(),
        ai_language: z.enum(['hindi', 'english', 'hinglish']).optional(),
      })
      .parse(req.body);

    if (body.logo !== undefined) {
      if (body.logo && !/^data:image\/(png|jpe?g|webp);base64,/.test(body.logo)) {
        throw badRequest('Logo must be a PNG or JPG image.');
      }
      if (body.logo && body.logo.length > MAX_LOGO_BYTES) {
        throw badRequest('Logo image is too large. Please use an image under 200 KB.');
      }
    }

    const db = getDb();
    const sets: string[] = [];
    const params: unknown[] = [];
    const scalar: Array<[keyof typeof body, string]> = [
      ['name', 'name'],
      ['owner_name', 'owner_name'],
      ['phone', 'phone'],
      ['email', 'email'],
      ['address', 'address'],
      ['gstin', 'gstin'],
      ['logo', 'logo'],
      ['industry', 'industry'],
      ['default_tax_rate', 'default_tax_rate'],
      ['payment_terms', 'payment_terms'],
      ['quotation_validity_days', 'quotation_validity_days'],
      ['terms_text', 'terms_text'],
      ['ai_language', 'ai_language'],
    ];
    for (const [key, col] of scalar) {
      if (body[key] !== undefined) {
        sets.push(`${col} = ?`);
        params.push(body[key]);
      }
    }
    if (body.contact_channels !== undefined) {
      sets.push('contact_channels = ?');
      params.push(JSON.stringify(body.contact_channels));
    }
    if (body.onboarded !== undefined) {
      sets.push('onboarded = ?');
      params.push(body.onboarded ? 1 : 0);
    }
    if (sets.length > 0) {
      sets.push('updated_at = ?');
      db.prepare(`UPDATE businesses SET ${sets.join(', ')} WHERE id = ? AND user_id = ?`).run(
        ...params,
        nowIso(),
        req.business!.id,
        req.auth!.userId
      );
    }
    const updated = db.prepare('SELECT * FROM businesses WHERE id = ?').get(req.business!.id) as Record<string, unknown>;
    res.json({ business: publicBusiness(updated) });
  })
);
