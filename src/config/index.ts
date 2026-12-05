import path from 'node:path';
import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3002),
  INVENTORY_SERVICE_URL: z.string().url().default('http://localhost:3001'),
  INVENTORY_TIMEOUT_MS: z.coerce.number().int().positive().default(3000),
});

export type Config = z.output<typeof schema>;

/** Loads ./.env if present (real environment variables always win). */
export function loadEnvFile(): void {
  try {
    process.loadEnvFile(path.resolve(process.cwd(), '.env'));
  } catch {
    // optional file
  }
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const result = schema.safeParse(env);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `${issue.path.join('.')} ${issue.message}`).join('; ');
    throw new Error(`Invalid configuration: ${problems}`);
  }
  return result.data;
}
