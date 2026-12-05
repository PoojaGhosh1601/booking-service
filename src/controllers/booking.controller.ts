import { Router } from 'express';
import { availabilityQuerySchema, createBookingSchema } from '../dto/booking.dto';
import { baseUrl, param } from '../http';
import type { BookingService } from '../services/booking.service';

/** /api/v1/bookings */
export function bookingRouter(service: BookingService): Router {
  const router = Router();

  // Is the booking option available? (calls the Inventory Service)
  router.get('/availability/:itemId', async (req, res) => {
    const { quantity } = availabilityQuerySchema.parse(req.query);
    res.json(await service.checkAvailability(param(req, 'itemId'), quantity, req.requestId));
  });

  // Create a booking: checks Inventory first, then reduces the stock
  router.post('/', async (req, res) => {
    const body = createBookingSchema.parse(req.body ?? {});
    const booking = await service.createBooking(body, req.requestId);
    res.status(201).location(`${baseUrl(req)}${req.baseUrl}/${booking.id}`).json(booking);
  });

  router.get('/', async (_req, res) => {
    res.json(await service.list());
  });

  router.get('/:id', async (req, res) => {
    res.json(await service.get(param(req, 'id')));
  });

  // Cancel a booking and give the stock back
  router.delete('/:id', async (req, res) => {
    res.json(await service.cancelBooking(param(req, 'id'), req.requestId));
  });

  return router;
}
