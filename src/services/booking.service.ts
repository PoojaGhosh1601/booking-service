import { randomUUID } from 'node:crypto';
import type { InventoryGateway } from '../clients/inventory.client';
import { ConflictError, NotFoundError } from '../errors';
import { log } from '../logger';
import type { Booking, BookingRepository } from '../repositories/booking.repository';

export interface Availability {
  itemId: string;
  itemName: string;
  requestedQuantity: number;
  availableQuantity: number;
  available: boolean;
}

export interface NewBooking {
  itemId: string;
  quantity: number;
  customerName: string;
  customerEmail: string;
}

export class BookingService {
  constructor(
    private readonly repository: BookingRepository,
    private readonly inventory: InventoryGateway,
  ) {}

  /** Asks the Inventory Service whether the booking option is available. Changes nothing. */
  async checkAvailability(itemId: string, quantity: number, requestId: string): Promise<Availability> {
    const item = await this.inventory.getItem(itemId, requestId);
    return {
      itemId: item.id,
      itemName: item.name,
      requestedQuantity: quantity,
      availableQuantity: item.quantity,
      available: item.quantity >= quantity,
    };
  }

  /**
   * 1. GET the item from Inventory  2. refuse if stock is too low
   * 3. PUT the reduced quantity to Inventory  4. store the booking.
   * NOTE: steps 1-3 are not atomic. Two simultaneous bookings could both pass step 2.
   * A production system would use a dedicated "reserve" call in Inventory or a Saga.
   */
  async createBooking(input: NewBooking, requestId: string): Promise<Booking> {
    const item = await this.inventory.getItem(input.itemId, requestId);
    if (item.quantity < input.quantity) {
      log('warn', requestId, 'Booking rejected: insufficient stock', { itemId: item.id, requested: input.quantity, available: item.quantity });
      throw new ConflictError(`Insufficient stock for '${item.name}': requested ${input.quantity}, available ${item.quantity}`);
    }

    await this.inventory.setQuantity(item, item.quantity - input.quantity, requestId);

    const booking: Booking = {
      id: randomUUID(),
      itemId: item.id,
      itemName: item.name,
      quantity: input.quantity,
      customerName: input.customerName,
      customerEmail: input.customerEmail.toLowerCase(),
      status: 'CONFIRMED',
      createdAt: new Date().toISOString(),
    };
    try {
      const saved = await this.repository.save(booking);
      log('info', requestId, 'Booking confirmed', { bookingId: saved.id, itemId: item.id, quantity: input.quantity });
      return saved;
    } catch (error) {
      // compensate: give the stock back, then report the original failure
      await this.inventory
        .setQuantity(item, item.quantity, requestId)
        .catch((restoreError: unknown) => log('error', requestId, 'Could not restore stock after failed booking', { err: restoreError }));
      throw error;
    }
  }

  list(): Promise<Booking[]> {
    return this.repository.findAll();
  }

  async get(id: string): Promise<Booking> {
    const booking = await this.repository.findById(id);
    if (!booking) throw new NotFoundError(`Booking not found: ${id}`);
    return booking;
  }

  /** Cancels a booking and returns the stock to Inventory. Cancelling twice is harmless. */
  async cancelBooking(id: string, requestId: string): Promise<Booking> {
    const booking = await this.get(id);
    if (booking.status === 'CANCELLED') return booking;

    try {
      const item = await this.inventory.getItem(booking.itemId, requestId);
      await this.inventory.setQuantity(item, item.quantity + booking.quantity, requestId);
    } catch (error) {
      if (!(error instanceof NotFoundError)) throw error; // inventory down: keep the booking confirmed
      log('warn', requestId, 'Inventory item no longer exists; cancelling without restoring stock', { itemId: booking.itemId });
    }

    return this.repository.save({ ...booking, status: 'CANCELLED', cancelledAt: new Date().toISOString() });
  }
}
