import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';

/** Application error with an HTTP status and safe (user-facing) message. */
export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = 'error', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (msg: string, details?: unknown) => new ApiError(400, msg, 'bad_request', details);
export const unauthorized = (msg = 'Please sign in to continue.') => new ApiError(401, msg, 'unauthorized');
export const forbidden = (msg = 'You do not have access to this resource.') => new ApiError(403, msg, 'forbidden');
export const notFound = (msg = 'Not found.') => new ApiError(404, msg, 'not_found');
export const conflict = (msg: string) => new ApiError(409, msg, 'conflict');
export const tooMany = (msg: string) => new ApiError(429, msg, 'rate_limited');

/** Wrap async route handlers so rejections reach the central error handler. */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

/** The single place raw errors become API responses. Never leaks stack traces. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    const first = err.issues[0];
    const field = first?.path?.join('.');
    res.status(422).json({
      error: {
        code: 'validation_error',
        message: field ? `${field}: ${first.message}` : 'Please check the entered details and try again.',
        details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      },
    });
    return;
  }
  if (err instanceof ApiError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  // Log the real error server-side; show the user something friendly.
  console.error('[unhandled]', err);
  res.status(500).json({
    error: { code: 'internal_error', message: 'Something went wrong. Please try again.' },
  });
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: { code: 'not_found', message: 'Not found.' } });
}
