import type { NextFunction, Request, Response } from 'express';
import { log } from '../logger';

export function requestLogger() {
  return (req: Request, res: Response, next: NextFunction): void => {
    const started = Date.now();
    res.on('finish', () => {
      log(req.path.startsWith('/health') ? 'debug' : 'info', req.requestId, `${req.method} ${req.originalUrl} -> ${res.statusCode}`, {
        durationMs: Date.now() - started,
      });
    });
    next();
  };
}
