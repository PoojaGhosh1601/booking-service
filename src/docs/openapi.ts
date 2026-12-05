const errorResponse = (description: string) => ({
  description,
  content: { 'application/json': { schema: { $ref: '#/components/schemas/ErrorResponse' } } },
});
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema: object) => ({ 'application/json': { schema } });

const idParam = { name: 'id', in: 'path', required: true, description: 'Booking id', schema: { type: 'string' } };

/** OpenAPI 3 description served at /api-docs.json and rendered by Swagger UI at /api-docs. */
export const openApiDocument = {
  openapi: '3.0.3',
  info: {
    title: 'Booking Service',
    version: '1.0.0',
    description:
      'Creates bookings. Before a booking is confirmed the Inventory Service is called to check (and then reduce) the stock.',
  },
  servers: [{ url: '/' }],
  tags: [{ name: 'Bookings' }, { name: 'Health' }],
  paths: {
    '/api/v1/bookings/availability/{itemId}': {
      get: {
        tags: ['Bookings'],
        summary: 'Check whether a booking option is available',
        description: 'Calls the Inventory Service. Nothing is reserved.',
        parameters: [
          { name: 'itemId', in: 'path', required: true, description: 'Inventory item id', schema: { type: 'string' }, example: 'inv-001' },
          { name: 'quantity', in: 'query', required: false, description: 'Units wanted (default 1)', schema: { type: 'integer', minimum: 1, default: 1 } },
        ],
        responses: {
          '200': { description: 'Availability result', content: json(ref('Availability')) },
          '400': errorResponse('Invalid quantity'),
          '404': errorResponse('Inventory item not found'),
          '503': errorResponse('Inventory service unavailable'),
        },
      },
    },
    '/api/v1/bookings': {
      post: {
        tags: ['Bookings'],
        summary: 'Create a booking',
        description: 'Checks the Inventory Service, rejects with 409 if stock is too low, otherwise reduces the stock and confirms the booking.',
        requestBody: { required: true, content: json(ref('CreateBookingRequest')) },
        responses: {
          '201': {
            description: 'Booking confirmed',
            headers: { Location: { schema: { type: 'string' } } },
            content: json(ref('Booking')),
          },
          '400': errorResponse('Validation failed'),
          '404': errorResponse('Inventory item not found'),
          '409': errorResponse('Insufficient stock'),
          '502': errorResponse('Unexpected response from the Inventory Service'),
          '503': errorResponse('Inventory service unavailable'),
        },
      },
      get: {
        tags: ['Bookings'],
        summary: 'List bookings',
        responses: { '200': { description: 'All bookings', content: json({ type: 'array', items: ref('Booking') }) } },
      },
    },
    '/api/v1/bookings/{id}': {
      get: {
        tags: ['Bookings'],
        summary: 'Get a booking',
        parameters: [idParam],
        responses: { '200': { description: 'The booking', content: json(ref('Booking')) }, '404': errorResponse('Booking not found') },
      },
      delete: {
        tags: ['Bookings'],
        summary: 'Cancel a booking',
        description: 'Marks the booking CANCELLED and returns the units to the Inventory Service. Cancelling twice is harmless.',
        parameters: [idParam],
        responses: {
          '200': { description: 'Cancelled booking', content: json(ref('Booking')) },
          '404': errorResponse('Booking not found'),
          '503': errorResponse('Inventory service unavailable (booking stays confirmed)'),
        },
      },
    },
    '/health': {
      get: { tags: ['Health'], summary: 'Liveness check', responses: { '200': { description: 'Service is running' } } },
    },
    '/health/ready': {
      get: {
        tags: ['Health'],
        summary: 'Readiness check (includes the Inventory Service)',
        responses: { '200': { description: 'Ready' }, '503': { description: 'Inventory service is not reachable' } },
      },
    },
  },
  components: {
    schemas: {
      Availability: {
        type: 'object',
        properties: {
          itemId: { type: 'string' },
          itemName: { type: 'string' },
          requestedQuantity: { type: 'integer' },
          availableQuantity: { type: 'integer' },
          available: { type: 'boolean' },
        },
      },
      CreateBookingRequest: {
        type: 'object',
        required: ['itemId', 'quantity', 'customerName', 'customerEmail'],
        properties: {
          itemId: { type: 'string', example: 'inv-001' },
          quantity: { type: 'integer', minimum: 1, example: 2 },
          customerName: { type: 'string', example: 'Ada Lovelace' },
          customerEmail: { type: 'string', example: 'ada@example.com' },
        },
      },
      Booking: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          itemId: { type: 'string' },
          itemName: { type: 'string' },
          quantity: { type: 'integer' },
          customerName: { type: 'string' },
          customerEmail: { type: 'string' },
          status: { type: 'string', enum: ['CONFIRMED', 'CANCELLED'] },
          createdAt: { type: 'string', format: 'date-time' },
          cancelledAt: { type: 'string', format: 'date-time' },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          timestamp: { type: 'string', format: 'date-time' },
          status: { type: 'integer', example: 409 },
          error: { type: 'string', example: 'Conflict' },
          message: { type: 'string', example: "Insufficient stock for 'Laptop 15 inch': requested 30, available 25" },
          path: { type: 'string' },
          requestId: { type: 'string' },
        },
      },
    },
  },
};
