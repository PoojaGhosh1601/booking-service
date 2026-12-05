import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
    }
  }
}

const SAFE_ID = /^[\w.:-]{1,128}$/;

/** Accepts X-Request-Id from the caller (or generates one) and echoes it on the response. */
export function requestId() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const incoming = (req.header('x-request-id') ?? '').trim();
    req.requestId = SAFE_ID.test(incoming) ? incoming : randomUUID();
    res.setHeader('X-Request-Id', req.requestId);
    next();
  };
}
