import { z } from 'zod';
import { BadGatewayError, NotFoundError, ServiceUnavailableError } from '../errors';

export interface InventoryItem {
  id: string;
  sku: string;
  name: string;
  quantity: number;
  price: number;
  location?: string;
}

/** Port: what the booking logic needs from the Inventory Service. */
export interface InventoryGateway {
  getItem(itemId: string, requestId: string): Promise<InventoryItem>;
  /** Writes a new stock level (PUT /api/v1/inventory/:id keeping the other fields). */
  setQuantity(item: InventoryItem, quantity: number, requestId: string): Promise<InventoryItem>;
  isHealthy(): Promise<boolean>;
}

// The booking service only trusts the fields it needs; anything else in the response is ignored.
const itemSchema = z.object({
  id: z.string(),
  sku: z.string(),
  name: z.string(),
  quantity: z.number(),
  price: z.number(),
  location: z.string().optional(),
});

export interface HttpInventoryClientOptions {
  baseUrl: string;
  timeoutMs: number;
  fetchImpl?: typeof fetch;
}

/** Adapter: calls the Inventory Service over HTTP. */
export class HttpInventoryClient implements InventoryGateway {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly options: HttpInventoryClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, '');
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  async getItem(itemId: string, requestId: string): Promise<InventoryItem> {
    const response = await this.send('GET', `/api/v1/inventory/${encodeURIComponent(itemId)}`, requestId);
    return this.readItem(response, itemId);
  }

  async setQuantity(item: InventoryItem, quantity: number, requestId: string): Promise<InventoryItem> {
    const body = { name: item.name, quantity, price: item.price, ...(item.location ? { location: item.location } : {}) };
    const response = await this.send('PUT', `/api/v1/inventory/${encodeURIComponent(item.id)}`, requestId, body);
    return this.readItem(response, item.id);
  }

  async isHealthy(): Promise<boolean> {
    try {
      const response = await this.fetchImpl(`${this.baseUrl}/health`, { signal: AbortSignal.timeout(this.options.timeoutMs) });
      return response.ok;
    } catch {
      return false;
    }
  }

  private async send(method: string, path: string, requestId: string, body?: unknown): Promise<Response> {
    try {
      return await this.fetchImpl(`${this.baseUrl}${path}`, {
        method,
        headers: {
          Accept: 'application/json',
          'X-Request-Id': requestId, // keeps one id across both services' logs
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch (cause) {
      throw new ServiceUnavailableError('Inventory service is unavailable', { cause });
    }
  }

  private async readItem(response: Response, itemId: string): Promise<InventoryItem> {
    if (response.status === 404) throw new NotFoundError(`Inventory item not found: ${itemId}`);
    if (!response.ok) throw new BadGatewayError(`Inventory service responded with HTTP ${response.status}`);
    try {
      return itemSchema.parse(await response.json());
    } catch (cause) {
      throw new BadGatewayError('Inventory service returned an unexpected response', { cause });
    }
  }
}
