export type BookingStatus = 'CONFIRMED' | 'CANCELLED';

export interface Booking {
  id: string;
  itemId: string;
  itemName: string;
  quantity: number;
  customerName: string;
  customerEmail: string;
  status: BookingStatus;
  createdAt: string;
  cancelledAt?: string;
}

export interface BookingRepository {
  findAll(): Promise<Booking[]>;
  findById(id: string): Promise<Booking | undefined>;
  save(booking: Booking): Promise<Booking>;
}
