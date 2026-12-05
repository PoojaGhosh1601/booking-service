import { describe, expect, it, vi } from 'vitest';
import { HttpInventoryClient } from '../src/clients/inventory.client';
import { BadGatewayError, NotFoundError, ServiceUnavailableError } from '../src/errors';

const item = { id: 'inv-001', sku: 'LAPTOP-15', name: 'Laptop', quantity: 5, price: 1000, location: 'A', createdAt: 'x', updatedAt: 'y' };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const client = (fetchImpl: ReturnType<typeof vi.fn>) =>
  new HttpInventoryClient({ baseUrl: 'http://inventory:3001/', timeoutMs: 100, fetchImpl: fetchImpl as unknown as typeof fetch });

describe('HttpInventoryClient', () => {
  it('GETs the item and forwards the request id', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => json(item));
    const result = await client(fetchMock).getItem('inv 001', 'req-7');
    expect(result).toMatchObject({ id: 'inv-001', quantity: 5 });
    const [url, init] = fetchMock.mock.calls[0] as [string, { method: string; headers: Record<string, string> }];
    expect(url).toBe('http://inventory:3001/api/v1/inventory/inv%20001');
    expect(init.method).toBe('GET');
    expect(init.headers['X-Request-Id']).toBe('req-7');
  });

  it('maps 404 to NotFoundError', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => json({}, 404));
    await expect(client(fetchMock).getItem('x', 'r')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('maps connection failures and timeouts to 503', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    await expect(client(fetchMock).getItem('x', 'r')).rejects.toBeInstanceOf(ServiceUnavailableError);
  });

  it('maps unexpected statuses and bodies to 502', async () => {
    const serverError = vi.fn().mockImplementation(async () => json({}, 500));
    await expect(client(serverError).getItem('x', 'r')).rejects.toBeInstanceOf(BadGatewayError);
    const badBody = vi.fn().mockImplementation(async () => json({ nope: true }));
    await expect(client(badBody).getItem('x', 'r')).rejects.toBeInstanceOf(BadGatewayError);
  });

  it('PUTs the full record with the new quantity', async () => {
    const fetchMock = vi.fn().mockImplementation(async () => json({ ...item, quantity: 3 }));
    const result = await client(fetchMock).setQuantity(item, 3, 'req-8');
    expect(result.quantity).toBe(3);
    const [url, init] = fetchMock.mock.calls[0] as [string, { method: string; body: string }];
    expect(url).toBe('http://inventory:3001/api/v1/inventory/inv-001');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ name: 'Laptop', quantity: 3, price: 1000, location: 'A' });
  });

  it('reports health', async () => {
    expect(await client(vi.fn().mockImplementation(async () => json({ status: 'UP' }))).isHealthy()).toBe(true);
    expect(await client(vi.fn().mockRejectedValue(new Error('down'))).isHealthy()).toBe(false);
  });
});
