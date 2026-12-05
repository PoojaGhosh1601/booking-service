import type { Request } from 'express';

/** Reads a path parameter as a string. */
export function param(req: Request, name: string): string {
  const value = (req.params as Record<string, string | string[] | undefined>)[name];
  return Array.isArray(value) ? value.join('/') : (value ?? '');
}

export function baseUrl(req: Request): string {
  return `${req.protocol}://${req.get('host')}`;
}
