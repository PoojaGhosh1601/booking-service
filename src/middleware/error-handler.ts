import { STATUS_CODES } from 'node:http';
import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { AppError, NotFoundError } from '../errors';
import { log } from '../logger';

export function notFoundHandler() {
  return (req: Request, _res: Response, next: NextFunction): void => {
    next(new NotFoundError(`No handler found for ${req.method} ${req.path}`));
  };
}

function classify(err: unknown): { status: number; message: string } {
  if (err instanceof ZodError) {
    const message = err.issues
      .map((issue) => (issue.path.length > 0 ? `${issue.path.join('.')} ${issue.message}` : issue.message))
      .join('; ');
    return { status: 400, message };
  }
  if (err instanceof AppError) return { status: err.status, message: err.message };
  const candidate = err as { type?: string } | null;
  if (candidate?.type === 'entity.parse.failed') {
    return { status: 400, message: 'Request body is not valid JSON' };
  }
  if (candidate?.type === 'entity.too.large') return { status: 413, message: 'Request body is too large' };
  return { status: 500, message: 'Internal server error' };
}

/** Every error leaves the API in the same shape. Unexpected errors never leak internals. */
export function errorHandler() {
  return (err: unknown, req: Request, res: Response, next: NextFunction): void => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const { status, message } = classify(err);
    if (status >= 500) log('error', req.requestId, `${req.method} ${req.originalUrl} failed`, { err });
    else log('warn', req.requestId, `${req.method} ${req.originalUrl} rejected: ${message}`);

    res.status(status).json({
      timestamp: new Date().toISOString(),
      status,
      error: STATUS_CODES[status] ?? 'Error',
      message,
      path: req.originalUrl,
      requestId: req.requestId,
    });
  };
}
