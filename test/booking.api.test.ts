import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { ServiceUnavailableError } from '../src/errors';
import { InMemoryBookingRepository } from '../src/repositories/in-memory-booking.repository';
import { FakeInventory } from './helpers';

const body = { itemId: 'inv-001', quantity: 2, customerName: 'Ada Lovelace', customerEmail: 'ada@example.com' };

function setup() {
  const inventory = new FakeInventory();
  return { inventory, app: createApp({ repository: new InMemoryBookingRepository(), inventory }) };
}

describe('Booking API', () => {
  it('GET availability asks the inventory', async () => {
    const { app } = setup();
    const ok = await request(app).get('/api/v1/bookings/availability/inv-001').query({ quantity: 3 }).expect(200);
    expect(ok.body).toEqual({ itemId: 'inv-001', itemName: 'Laptop 15 inch', requestedQuantity: 3, availableQuantity: 5, available: true });
    expect((await request(app).get('/api/v1/bookings/availability/inv-003').expect(200)).body.available).toBe(false);
    await request(app).get('/api/v1/bookings/availability/unknown').expect(404);
    await request(app).get('/api/v1/bookings/availability/inv-001').query({ quantity: 0 }).expect(400);
  });

  it('POST confirms a booking (201 + Location) and reduces the stock', async () => {
    const { app, inventory } = setup();
    const res = await request(app).post('/api/v1/bookings').send(body);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ status: 'CONFIRMED', itemId: 'inv-001', quantity: 2 });
    expect(res.headers.location).toMatch(new RegExp(`/api/v1/bookings/${res.body.id}$`));
    expect(inventory.stock('inv-001')).toBe(3);
  });

  it('POST validates the body', async () => {
    const { app } = setup();
    const res = await request(app).post('/api/v1/bookings').send({ itemId: '', quantity: 0, customerEmail: 'nope' }).expect(400);
    expect(res.body.message).toContain('itemId must not be blank');
    expect(res.body.message).toContain('quantity must be at least 1');
    expect(res.body.message).toContain('customerName is required');
    expect(res.body.message).toContain('customerEmail must be a well-formed email address');
  });

  it('POST answers 409 for insufficient stock, 404 for unknown item, 503 when inventory is down', async () => {
    const { app, inventory } = setup();
    const low = await request(app).post('/api/v1/bookings').send({ ...body, quantity: 99 }).expect(409);
    expect(low.body.message).toContain('requested 99, available 5');
    await request(app).post('/api/v1/bookings').send({ ...body, itemId: 'nope' }).expect(404);
    inventory.failure = new ServiceUnavailableError('Inventory service is unavailable');
    const down = await request(app).post('/api/v1/bookings').send(body).expect(503);
    expect(down.body.message).toBe('Inventory service is unavailable');
  });

  it('GET reads bookings and DELETE cancels with stock restored', async () => {
    const { app, inventory } = setup();
    const created = (await request(app).post('/api/v1/bookings').send(body).expect(201)).body;
    expect((await request(app).get('/api/v1/bookings').expect(200)).body).toHaveLength(1);
    await request(app).get(`/api/v1/bookings/${created.id}`).expect(200);
    await request(app).get('/api/v1/bookings/unknown').expect(404);
    const cancelled = await request(app).delete(`/api/v1/bookings/${created.id}`).expect(200);
    expect(cancelled.body.status).toBe('CANCELLED');
    expect(inventory.stock('inv-001')).toBe(5);
  });

  it('readiness reflects the inventory service; liveness does not', async () => {
    const { app, inventory } = setup();
    await request(app).get('/health/ready').expect(200);
    inventory.failure = new ServiceUnavailableError('down');
    await request(app).get('/health/ready').expect(503);
    await request(app).get('/health').expect(200, { status: 'UP' });
  });

  it('serves Swagger documentation', async () => {
    const { app } = setup();
    const docs = await request(app).get('/api-docs.json').expect(200);
    expect(docs.body.paths['/api/v1/bookings']).toBeDefined();
    await request(app).get('/api-docs/').expect(200).expect('Content-Type', /html/);
  });
});
