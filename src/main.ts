import { createApp } from './app';
import { HttpInventoryClient } from './clients/inventory.client';
import { loadConfig, loadEnvFile } from './config';
import { log } from './logger';
import { InMemoryBookingRepository } from './repositories/in-memory-booking.repository';

function main(): void {
  loadEnvFile();
  const config = loadConfig();

  const app = createApp({
    repository: new InMemoryBookingRepository(),
    inventory: new HttpInventoryClient({ baseUrl: config.INVENTORY_SERVICE_URL, timeoutMs: config.INVENTORY_TIMEOUT_MS }),
  });

  const server = app.listen(config.PORT, () => {
    log('info', 'startup', `booking-service listening on port ${config.PORT}`, {
      swagger: `http://localhost:${config.PORT}/api-docs`,
      inventoryService: config.INVENTORY_SERVICE_URL,
    });
  });

  const shutdown = (signal: string): void => {
    log('info', 'shutdown', `${signal} received, shutting down`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

try {
  main();
} catch (error) {
  log('error', 'startup', 'booking-service failed to start', { err: error });
  process.exit(1);
}
