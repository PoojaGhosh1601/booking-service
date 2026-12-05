import type { Booking, BookingRepository } from './booking.repository';

/** In-memory adapter (data is lost on restart). */
export class InMemoryBookingRepository implements BookingRepository {
  private readonly bookings = new Map<string, Booking>();

  async findAll(): Promise<Booking[]> {
    return [...this.bookings.values()].map((booking) => ({ ...booking }));
  }

  async findById(id: string): Promise<Booking | undefined> {
    const booking = this.bookings.get(id);
    return booking ? { ...booking } : undefined;
  }

  async save(booking: Booking): Promise<Booking> {
    this.bookings.set(booking.id, { ...booking });
    return { ...booking };
  }
}
