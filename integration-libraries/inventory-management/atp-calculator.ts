/**
 * Available to Promise (ATP) Calculator
 * Calculates inventory available for customer orders
 */

import { InventoryItem, ATPResult } from './types';

/**
 * ATP Calculator Service
 */
export class ATPCalculator {
  /**
   * Calculate Available to Promise for a single SKU
   * @param inventory - Inventory item details
   * @param requestedQuantity - Quantity customer wants to order
   * @returns ATP calculation result
   */
  calculateATP(inventory: InventoryItem, requestedQuantity: number): ATPResult {
    const onHand = inventory.quantityOnHand || 0;
    const reserved = inventory.quantityReserved || 0;
    const incoming = inventory.quantityIncoming || 0;

    // ATP = On Hand - Reserved + Incoming
    const netAvailable = onHand - reserved;
    const availableToPromise = netAvailable + incoming;

    const canFulfill = availableToPromise >= requestedQuantity;
    const shortfall = canFulfill ? 0 : requestedQuantity - availableToPromise;

    return {
      sku: inventory.sku,
      availableToPromise,
      breakdown: {
        onHand,
        reserved,
        incoming,
        netAvailable,
      },
      canFulfill,
      shortfall: shortfall > 0 ? shortfall : undefined,
    };
  }

  /**
   * Calculate ATP across multiple warehouses
   * @param inventoryItems - Array of inventory from different warehouses
   * @param requestedQuantity - Total quantity requested
   * @returns Aggregated ATP result
   */
  calculateMultiWarehouseATP(
    inventoryItems: InventoryItem[],
    requestedQuantity: number
  ): ATPResult & { warehouses: Array<{ warehouseId: string; atp: number }> } {
    let totalOnHand = 0;
    let totalReserved = 0;
    let totalIncoming = 0;

    const warehouses = inventoryItems.map(item => {
      const atp = item.quantityOnHand - item.quantityReserved + (item.quantityIncoming || 0);
      totalOnHand += item.quantityOnHand;
      totalReserved += item.quantityReserved;
      totalIncoming += item.quantityIncoming || 0;

      return {
        warehouseId: item.warehouseId,
        atp,
      };
    });

    const netAvailable = totalOnHand - totalReserved;
    const availableToPromise = netAvailable + totalIncoming;
    const canFulfill = availableToPromise >= requestedQuantity;
    const shortfall = canFulfill ? 0 : requestedQuantity - availableToPromise;

    return {
      sku: inventoryItems[0]?.sku || 'UNKNOWN',
      availableToPromise,
      breakdown: {
        onHand: totalOnHand,
        reserved: totalReserved,
        incoming: totalIncoming,
        netAvailable,
      },
      canFulfill,
      shortfall: shortfall > 0 ? shortfall : undefined,
      warehouses,
    };
  }

  /**
   * Calculate ATP with time periods (future ATP)
   * @param inventory - Current inventory
   * @param scheduledReceipts - Array of scheduled incoming inventory
   * @param scheduledDemand - Array of scheduled outgoing orders
   * @returns Time-phased ATP
   */
  calculateTimePhasedATP(
    inventory: InventoryItem,
    scheduledReceipts: Array<{ date: Date; quantity: number }>,
    scheduledDemand: Array<{ date: Date; quantity: number }>
  ): Array<{ date: Date; atp: number; cumulativeATP: number }> {
    const timeline: Array<{ date: Date; atp: number; cumulativeATP: number }> = [];

    // Start with current ATP
    let runningBalance = inventory.quantityOnHand - inventory.quantityReserved;

    // Combine and sort all events by date
    const events: Array<{ date: Date; quantity: number; type: 'receipt' | 'demand' }> = [
      ...scheduledReceipts.map(r => ({ date: r.date, quantity: r.quantity, type: 'receipt' as const })),
      ...scheduledDemand.map(d => ({ date: d.date, quantity: -d.quantity, type: 'demand' as const })),
    ].sort((a, b) => a.date.getTime() - b.date.getTime());

    // Calculate ATP for each time period
    for (const event of events) {
      runningBalance += event.quantity;
      timeline.push({
        date: event.date,
        atp: event.quantity,
        cumulativeATP: runningBalance,
      });
    }

    return timeline;
  }

  /**
   * Batch ATP calculation for multiple SKUs
   * @param inventoryItems - Array of inventory items
   * @param orders - Map of SKU to requested quantity
   * @returns Map of SKU to ATP result
   */
  batchCalculateATP(
    inventoryItems: InventoryItem[],
    orders: Map<string, number>
  ): Map<string, ATPResult> {
    const results = new Map<string, ATPResult>();

    // Group inventory by SKU
    const inventoryBySku = new Map<string, InventoryItem[]>();
    for (const item of inventoryItems) {
      if (!inventoryBySku.has(item.sku)) {
        inventoryBySku.set(item.sku, []);
      }
      inventoryBySku.get(item.sku)!.push(item);
    }

    // Calculate ATP for each ordered SKU
    for (const [sku, quantity] of orders) {
      const skuInventory = inventoryBySku.get(sku) || [];

      if (skuInventory.length === 0) {
        // No inventory found
        results.set(sku, {
          sku,
          availableToPromise: 0,
          breakdown: {
            onHand: 0,
            reserved: 0,
            incoming: 0,
            netAvailable: 0,
          },
          canFulfill: false,
          shortfall: quantity,
        });
      } else if (skuInventory.length === 1) {
        // Single warehouse
        results.set(sku, this.calculateATP(skuInventory[0], quantity));
      } else {
        // Multiple warehouses
        results.set(sku, this.calculateMultiWarehouseATP(skuInventory, quantity));
      }
    }

    return results;
  }

  /**
   * Check if order can be completely fulfilled
   * @param atpResults - Array of ATP results
   * @returns True if all items can be fulfilled
   */
  canFulfillOrder(atpResults: ATPResult[]): boolean {
    return atpResults.every(result => result.canFulfill);
  }

  /**
   * Get partial fulfillment options
   * @param atpResults - Array of ATP results
   * @returns Fulfillment analysis
   */
  getPartialFulfillmentOptions(atpResults: ATPResult[]): {
    canFullyFulfill: boolean;
    fullyAvailable: string[];
    partiallyAvailable: Array<{ sku: string; available: number; shortfall: number }>;
    unavailable: string[];
  } {
    const fullyAvailable: string[] = [];
    const partiallyAvailable: Array<{ sku: string; available: number; shortfall: number }> = [];
    const unavailable: string[] = [];

    for (const result of atpResults) {
      if (result.canFulfill) {
        fullyAvailable.push(result.sku);
      } else if (result.availableToPromise > 0) {
        partiallyAvailable.push({
          sku: result.sku,
          available: result.availableToPromise,
          shortfall: result.shortfall || 0,
        });
      } else {
        unavailable.push(result.sku);
      }
    }

    return {
      canFullyFulfill: unavailable.length === 0 && partiallyAvailable.length === 0,
      fullyAvailable,
      partiallyAvailable,
      unavailable,
    };
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const atpCalc = new ATPCalculator();
 *
 * // Single SKU ATP check
 * const result = atpCalc.calculateATP({
 *   sku: 'WIDGET-001',
 *   warehouseId: 'WH-NYC',
 *   quantityOnHand: 100,
 *   quantityReserved: 30,
 *   quantityIncoming: 50
 * }, 75);
 *
 * console.log(result.canFulfill); // true
 * console.log(result.availableToPromise); // 120
 *
 * // Multi-warehouse ATP
 * const multiResult = atpCalc.calculateMultiWarehouseATP([
 *   { sku: 'WIDGET-001', warehouseId: 'WH-NYC', quantityOnHand: 50, quantityReserved: 10 },
 *   { sku: 'WIDGET-001', warehouseId: 'WH-LA', quantityOnHand: 75, quantityReserved: 20 }
 * ], 90);
 *
 * // Batch calculation
 * const orders = new Map([
 *   ['WIDGET-001', 50],
 *   ['WIDGET-002', 25],
 *   ['WIDGET-003', 100]
 * ]);
 *
 * const batchResults = atpCalc.batchCalculateATP($json.inventory, orders);
 * const fulfillment = atpCalc.getPartialFulfillmentOptions(Array.from(batchResults.values()));
 *
 * return fulfillment;
 */
