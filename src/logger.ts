export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const order: Record<LogLevel, number> = { debug: 10, info: 20, warn: 30, error: 40 };

/** Minimal structured (JSON) logger. LOG_LEVEL=debug|info|warn|error|silent */
export function log(level: LogLevel, requestId: string, message: string, data: Record<string, unknown> = {}): void {
  const configured = process.env.LOG_LEVEL ?? 'info';
  if (configured === 'silent') return;
  const minimum = order[configured as LogLevel] ?? order.info;
  if (order[level] < minimum) return;

  const details: Record<string, unknown> = { ...data };
  if (details.err instanceof Error) {
    details.err = { name: details.err.name, message: details.err.message, stack: details.err.stack };
  }
  const line = JSON.stringify({ time: new Date().toISOString(), level, requestId, message, ...details });
  if (level === 'error') console.error(line);
  else console.log(line);
}
