import type { InventoryGateway, InventoryItem } from '../src/clients/inventory.client';
import { NotFoundError } from '../src/errors';

/** Stand-in for the Inventory Service: keeps stock in a map and records every call. */
export class FakeInventory implements InventoryGateway {
  readonly items = new Map<string, InventoryItem>();
  readonly calls: string[] = [];
  failure?: Error;

  constructor() {
    this.items.set('inv-001', { id: 'inv-001', sku: 'LAPTOP-15', name: 'Laptop 15 inch', quantity: 5, price: 1000, location: 'A' });
    this.items.set('inv-003', { id: 'inv-003', sku: 'MONITOR-27', name: '27 inch monitor', quantity: 0, price: 300 });
  }

  stock(id: string): number | undefined {
    return this.items.get(id)?.quantity;
  }

  async getItem(itemId: string): Promise<InventoryItem> {
    this.calls.push(`GET ${itemId}`);
    if (this.failure) throw this.failure;
    const item = this.items.get(itemId);
    if (!item) throw new NotFoundError(`Inventory item not found: ${itemId}`);
    return { ...item };
  }

  async setQuantity(item: InventoryItem, quantity: number): Promise<InventoryItem> {
    this.calls.push(`PUT ${item.id} quantity=${quantity}`);
    if (this.failure) throw this.failure;
    if (!this.items.has(item.id)) throw new NotFoundError(`Inventory item not found: ${item.id}`);
    const updated = { ...item, quantity };
    this.items.set(item.id, updated);
    return { ...updated };
  }

  async isHealthy(): Promise<boolean> {
    return !this.failure;
  }
}
