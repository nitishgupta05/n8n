/**
 * Pick List Generator
 * Creates optimized pick lists for warehouse order fulfillment
 */

import { PickList, PickTask, WarehouseLocation, InventoryItem } from './types';

export interface Order {
  orderId: string;
  lineItems: Array<{
    lineId: string;
    sku: string;
    quantity: number;
  }>;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
}

export interface InventoryLocation {
  sku: string;
  location: WarehouseLocation;
  quantityAvailable: number;
}

/**
 * Pick List Generator Service
 */
export class PickListGenerator {
  private warehouseId: string;

  constructor(warehouseId: string) {
    this.warehouseId = warehouseId;
  }

  /**
   * Generate optimized pick list for an order
   */
  generatePickList(
    order: Order,
    inventory: InventoryLocation[]
  ): PickList {
    const tasks: PickTask[] = [];
    let taskSequence = 1;

    // Create pick tasks for each line item
    for (const lineItem of order.lineItems) {
      const locations = inventory.filter(inv => inv.sku === lineItem.sku);

      if (locations.length === 0) {
        throw new Error(`No inventory found for SKU: ${lineItem.sku}`);
      }

      let remainingQuantity = lineItem.quantity;

      // Allocate from locations (prefer pick locations, then reserve)
      const sortedLocations = this.sortLocationsByPriority(locations);

      for (const invLocation of sortedLocations) {
        if (remainingQuantity <= 0) break;

        const pickQuantity = Math.min(
          remainingQuantity,
          invLocation.quantityAvailable
        );

        tasks.push({
          taskId: `PICK-${order.orderId}-${lineItem.lineId}-${taskSequence}`,
          orderId: order.orderId,
          lineId: lineItem.lineId,
          sku: lineItem.sku,
          quantity: pickQuantity,
          location: invLocation.location,
          priority: this.getPriorityScore(order.priority || 'normal'),
          status: 'pending',
          sequence: taskSequence++,
        });

        remainingQuantity -= pickQuantity;
      }

      if (remainingQuantity > 0) {
        throw new Error(
          `Insufficient inventory for SKU: ${lineItem.sku} (need ${remainingQuantity} more)`
        );
      }
    }

    // Optimize pick path
    const optimizedTasks = this.optimizePickPath(tasks);

    // Calculate total items and estimated time
    const totalItems = optimizedTasks.reduce((sum, task) => sum + task.quantity, 0);
    const estimatedTime = this.estimatePickTime(optimizedTasks);

    return {
      pickListId: `PL-${order.orderId}-${Date.now()}`,
      orderId: order.orderId,
      warehouseId: this.warehouseId,
      tasks: optimizedTasks,
      totalItems,
      estimatedTime,
      priority: order.priority || 'normal',
      status: 'pending',
      createdAt: new Date(),
    };
  }

  /**
   * Sort locations by priority (pick locations first, then by proximity)
   * @private
   */
  private sortLocationsByPriority(
    locations: InventoryLocation[]
  ): InventoryLocation[] {
    return [...locations].sort((a, b) => {
      // Prioritize pick locations over reserve
      const aIsPick = a.location.locationType === 'pick' ? 1 : 0;
      const bIsPick = b.location.locationType === 'pick' ? 1 : 0;

      if (aIsPick !== bIsPick) {
        return bIsPick - aIsPick;
      }

      // Then sort by zone/aisle (alphabetically for simplicity)
      const aPath = `${a.location.zone}-${a.location.aisle}`;
      const bPath = `${b.location.zone}-${b.location.aisle}`;

      return aPath.localeCompare(bPath);
    });
  }

  /**
   * Optimize pick path using nearest neighbor algorithm
   * @private
   */
  private optimizePickPath(tasks: PickTask[]): PickTask[] {
    if (tasks.length <= 1) return tasks;

    const optimized: PickTask[] = [];
    const remaining = [...tasks];

    // Start with first task (could be optimized to start from warehouse entrance)
    let current = remaining.shift()!;
    current.sequence = 1;
    optimized.push(current);

    // Pick nearest neighbor until all tasks are sequenced
    while (remaining.length > 0) {
      let nearestIndex = 0;
      let minDistance = Infinity;

      for (let i = 0; i < remaining.length; i++) {
        const distance = this.calculateDistance(
          current.location,
          remaining[i].location
        );

        if (distance < minDistance) {
          minDistance = distance;
          nearestIndex = i;
        }
      }

      current = remaining.splice(nearestIndex, 1)[0];
      current.sequence = optimized.length + 1;
      optimized.push(current);
    }

    return optimized;
  }

  /**
   * Calculate distance between two locations
   * @private
   */
  private calculateDistance(
    loc1: WarehouseLocation,
    loc2: WarehouseLocation
  ): number {
    // If coordinates available, use Euclidean distance
    if (loc1.coordinates && loc2.coordinates) {
      const dx = loc1.coordinates.x - loc2.coordinates.x;
      const dy = loc1.coordinates.y - loc2.coordinates.y;
      const dz = loc1.coordinates.z - loc2.coordinates.z;
      return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    // Otherwise, use aisle-based estimation
    const zoneDiff = loc1.zone === loc2.zone ? 0 : 100;
    const aisleDiff = Math.abs(
      parseInt(loc1.aisle) - parseInt(loc2.aisle)
    ) * 10;
    const rackDiff = Math.abs(
      parseInt(loc1.rack) - parseInt(loc2.rack)
    ) * 2;

    return zoneDiff + aisleDiff + rackDiff;
  }

  /**
   * Estimate pick time based on tasks
   * @private
   */
  private estimatePickTime(tasks: PickTask[]): number {
    // Base time per pick (seconds)
    const baseTimePerPick = 30;

    // Travel time between locations (seconds per unit distance)
    const travelTimePerUnit = 2;

    let totalTime = 0;

    for (let i = 0; i < tasks.length; i++) {
      // Add pick time
      totalTime += baseTimePerPick;

      // Add travel time
      if (i < tasks.length - 1) {
        const distance = this.calculateDistance(
          tasks[i].location,
          tasks[i + 1].location
        );
        totalTime += distance * travelTimePerUnit;
      }
    }

    // Convert to minutes
    return Math.ceil(totalTime / 60);
  }

  /**
   * Get priority score
   * @private
   */
  private getPriorityScore(priority: string): number {
    const scores: Record<string, number> = {
      urgent: 100,
      high: 75,
      normal: 50,
      low: 25,
    };
    return scores[priority] || 50;
  }

  /**
   * Generate pick lists for multiple orders (batch picking)
   */
  generateBatchPickLists(
    orders: Order[],
    inventory: InventoryLocation[]
  ): PickList[] {
    return orders.map(order => this.generatePickList(order, inventory));
  }

  /**
   * Consolidate multiple pick lists into zones
   */
  consolidateByZone(pickLists: PickList[]): Map<string, PickList[]> {
    const zoneMap = new Map<string, PickList[]>();

    for (const pickList of pickLists) {
      for (const task of pickList.tasks) {
        const zone = task.location.zone;

        if (!zoneMap.has(zone)) {
          zoneMap.set(zone, []);
        }

        // Check if pick list already in this zone
        const zoneLists = zoneMap.get(zone)!;
        if (!zoneLists.find(pl => pl.pickListId === pickList.pickListId)) {
          zoneLists.push(pickList);
        }
      }
    }

    return zoneMap;
  }

  /**
   * Split pick list by zone (for zone picking)
   */
  splitByZone(pickList: PickList): Map<string, PickList> {
    const zoneMap = new Map<string, PickList>();

    for (const task of pickList.tasks) {
      const zone = task.location.zone;

      if (!zoneMap.has(zone)) {
        zoneMap.set(zone, {
          ...pickList,
          pickListId: `${pickList.pickListId}-ZONE-${zone}`,
          tasks: [],
        });
      }

      zoneMap.get(zone)!.tasks.push(task);
    }

    // Recalculate totals for each zone
    for (const [zone, zonePickList] of zoneMap) {
      zonePickList.totalItems = zonePickList.tasks.reduce(
        (sum, task) => sum + task.quantity,
        0
      );
      zonePickList.estimatedTime = this.estimatePickTime(zonePickList.tasks);
    }

    return zoneMap;
  }

  /**
   * Get pick list statistics
   */
  getPickListStats(pickList: PickList): {
    totalTasks: number;
    totalItems: number;
    uniqueSkus: number;
    zones: string[];
    estimatedDistance: number;
    estimatedTime: number;
  } {
    const uniqueSkus = new Set(pickList.tasks.map(t => t.sku)).size;
    const zones = Array.from(new Set(pickList.tasks.map(t => t.location.zone)));

    let totalDistance = 0;
    for (let i = 0; i < pickList.tasks.length - 1; i++) {
      totalDistance += this.calculateDistance(
        pickList.tasks[i].location,
        pickList.tasks[i + 1].location
      );
    }

    return {
      totalTasks: pickList.tasks.length,
      totalItems: pickList.totalItems,
      uniqueSkus,
      zones,
      estimatedDistance: Math.round(totalDistance),
      estimatedTime: pickList.estimatedTime || 0,
    };
  }

  /**
   * Validate pick list
   */
  validatePickList(
    pickList: PickList,
    inventory: InventoryLocation[]
  ): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    for (const task of pickList.tasks) {
      const invLocation = inventory.find(
        inv =>
          inv.sku === task.sku &&
          inv.location.locationId === task.location.locationId
      );

      if (!invLocation) {
        errors.push(
          `Location ${task.location.locationId} not found for SKU ${task.sku}`
        );
      } else if (invLocation.quantityAvailable < task.quantity) {
        errors.push(
          `Insufficient quantity at location ${task.location.locationId} for SKU ${task.sku}`
        );
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const pickListGen = new PickListGenerator('WH-NYC');
 *
 * // Generate pick list for single order
 * const pickList = pickListGen.generatePickList(
 *   {
 *     orderId: 'ORD-12345',
 *     lineItems: [
 *       { lineId: 'L1', sku: 'WIDGET-001', quantity: 2 },
 *       { lineId: 'L2', sku: 'WIDGET-002', quantity: 1 }
 *     ],
 *     priority: 'high'
 *   },
 *   $json.inventory
 * );
 *
 * console.log(`Pick list created: ${pickList.pickListId}`);
 * console.log(`Total tasks: ${pickList.tasks.length}`);
 * console.log(`Estimated time: ${pickList.estimatedTime} minutes`);
 *
 * // Get statistics
 * const stats = pickListGen.getPickListStats(pickList);
 * console.log(`Unique SKUs: ${stats.uniqueSkus}`);
 * console.log(`Zones: ${stats.zones.join(', ')}`);
 * console.log(`Estimated distance: ${stats.estimatedDistance} units`);
 *
 * // Split by zone for zone picking
 * const zonePickLists = pickListGen.splitByZone(pickList);
 * for (const [zone, zoneList] of zonePickLists) {
 *   console.log(`Zone ${zone}: ${zoneList.tasks.length} tasks`);
 * }
 *
 * // Validate pick list
 * const validation = pickListGen.validatePickList(pickList, $json.inventory);
 * if (!validation.valid) {
 *   console.error('Validation errors:', validation.errors);
 * }
 *
 * return { pickList, stats, zonePickLists };
 */
