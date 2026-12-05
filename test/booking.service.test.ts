import { describe, expect, it } from 'vitest';
import { ConflictError, NotFoundError, ServiceUnavailableError } from '../src/errors';
import { InMemoryBookingRepository } from '../src/repositories/in-memory-booking.repository';
import { BookingService } from '../src/services/booking.service';
import { FakeInventory } from './helpers';

const request = { itemId: 'inv-001', quantity: 2, customerName: 'Ada', customerEmail: 'ADA@Example.com' };

function setup() {
  const inventory = new FakeInventory();
  const repository = new InMemoryBookingRepository();
  return { inventory, repository, service: new BookingService(repository, inventory) };
}

describe('BookingService', () => {
  it('reports availability from the inventory without changing stock', async () => {
    const { service, inventory } = setup();
    expect(await service.checkAvailability('inv-001', 5, 'r1')).toMatchObject({ available: true, availableQuantity: 5 });
    expect(await service.checkAvailability('inv-001', 6, 'r1')).toMatchObject({ available: false });
    expect(await service.checkAvailability('inv-003', 1, 'r1')).toMatchObject({ available: false, availableQuantity: 0 });
    expect(inventory.stock('inv-001')).toBe(5);
  });

  it('checks the inventory first, then reduces the stock and confirms the booking', async () => {
    const { service, inventory } = setup();
    const booking = await service.createBooking(request, 'r1');
    expect(booking).toMatchObject({ status: 'CONFIRMED', quantity: 2, itemName: 'Laptop 15 inch', customerEmail: 'ada@example.com' });
    expect(inventory.stock('inv-001')).toBe(3);
    expect(inventory.calls).toEqual(['GET inv-001', 'PUT inv-001 quantity=3']);
  });

  it('rejects with 409 when stock is insufficient and never updates the inventory', async () => {
    const { service, inventory } = setup();
    await expect(service.createBooking({ ...request, quantity: 6 }, 'r1')).rejects.toBeInstanceOf(ConflictError);
    await expect(service.createBooking({ ...request, itemId: 'inv-003', quantity: 1 }, 'r1')).rejects.toBeInstanceOf(ConflictError);
    expect(inventory.calls.every((call) => call.startsWith('GET'))).toBe(true);
    expect(await service.list()).toHaveLength(0);
  });

  it('answers 404 for an unknown inventory item', async () => {
    const { service } = setup();
    await expect(service.createBooking({ ...request, itemId: 'nope' }, 'r1')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('creates no booking when the inventory service is down', async () => {
    const { service, inventory } = setup();
    inventory.failure = new ServiceUnavailableError('Inventory service is unavailable');
    await expect(service.createBooking(request, 'r1')).rejects.toBeInstanceOf(ServiceUnavailableError);
    expect(await service.list()).toHaveLength(0);
  });

  it('restores the stock if saving the booking fails', async () => {
    const { inventory, repository } = setup();
    repository.save = async () => {
      throw new Error('disk full');
    };
    await expect(new BookingService(repository, inventory).createBooking(request, 'r1')).rejects.toThrow('disk full');
    expect(inventory.stock('inv-001')).toBe(5);
  });

  it('cancels a booking and returns the stock, idempotently', async () => {
    const { service, inventory } = setup();
    const booking = await service.createBooking(request, 'r1');
    const cancelled = await service.cancelBooking(booking.id, 'r2');
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.cancelledAt).toBeDefined();
    expect(inventory.stock('inv-001')).toBe(5);
    await service.cancelBooking(booking.id, 'r3');
    expect(inventory.stock('inv-001')).toBe(5);
  });

  it('keeps the booking confirmed when the inventory is down during cancellation', async () => {
    const { service, inventory } = setup();
    const booking = await service.createBooking(request, 'r1');
    inventory.failure = new ServiceUnavailableError('Inventory service is unavailable');
    await expect(service.cancelBooking(booking.id, 'r2')).rejects.toBeInstanceOf(ServiceUnavailableError);
    expect((await service.get(booking.id)).status).toBe('CONFIRMED');
  });

  it('cancels even when the inventory item was deleted meanwhile', async () => {
    const { service, inventory } = setup();
    const booking = await service.createBooking(request, 'r1');
    inventory.items.delete('inv-001');
    expect((await service.cancelBooking(booking.id, 'r2')).status).toBe('CANCELLED');
  });

  it('throws NotFoundError for an unknown booking', async () => {
    const { service } = setup();
    await expect(service.get('missing')).rejects.toBeInstanceOf(NotFoundError);
    await expect(service.cancelBooking('missing', 'r1')).rejects.toBeInstanceOf(NotFoundError);
  });
});
