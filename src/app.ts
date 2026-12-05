import express, { type Express } from 'express';
import swaggerUi from 'swagger-ui-express';
import type { InventoryGateway } from './clients/inventory.client';
import { bookingRouter } from './controllers/booking.controller';
import { openApiDocument } from './docs/openapi';
import { errorHandler, notFoundHandler } from './middleware/error-handler';
import { requestId } from './middleware/request-id';
import { requestLogger } from './middleware/request-logger';
import type { BookingRepository } from './repositories/booking.repository';
import { BookingService } from './services/booking.service';

export interface AppDependencies {
  repository: BookingRepository;
  inventory: InventoryGateway;
}

/** Composition root: wires the adapters (repository, inventory client) into the service and HTTP layer. */
export function createApp({ repository, inventory }: AppDependencies): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(requestId());
  app.use(requestLogger());
  app.use(express.json({ limit: '100kb' }));

  app.get('/health', (_req, res) => {
    res.json({ status: 'UP' });
  });
  app.get('/health/ready', async (_req, res) => {
    const up = await inventory.isHealthy();
    res.status(up ? 200 : 503).json({ status: up ? 'UP' : 'DOWN', dependencies: { inventory: up ? 'UP' : 'DOWN' } });
  });

  app.get('/api-docs.json', (_req, res) => {
    res.json(openApiDocument);
  });
  app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openApiDocument));
  app.get('/', (_req, res) => {
    res.redirect('/api-docs');
  });

  app.use('/api/v1/bookings', bookingRouter(new BookingService(repository, inventory)));

  app.use(notFoundHandler());
  app.use(errorHandler());
  return app;
}
