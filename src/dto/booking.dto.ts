import { z } from 'zod';

const text = z.string({ required_error: 'is required', invalid_type_error: 'must be a string' }).trim().min(1, 'must not be blank');

export const createBookingSchema = z.object({
  itemId: text,
  quantity: z
    .number({ required_error: 'is required', invalid_type_error: 'must be a number' })
    .int('must be a whole number')
    .min(1, 'must be at least 1'),
  customerName: text.max(100, 'must be at most 100 characters'),
  customerEmail: text.email('must be a well-formed email address'),
});

export const availabilityQuerySchema = z.object({
  quantity: z.coerce.number().int('must be a whole number').min(1, 'must be at least 1').default(1),
});
