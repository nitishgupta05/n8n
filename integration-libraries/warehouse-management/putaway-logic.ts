/**
 * Putaway Suggestion Logic
 * Determines optimal storage locations for received inventory
 */

import { PutawayTask, WarehouseLocation, InventoryItem } from './types';

export interface LocationMetrics {
  location: WarehouseLocation;
  occupancy: number; // Current % full
  accessibility: number; // 0-100 score
  velocity: 'fast' | 'medium' | 'slow'; // Pick velocity zone
  lastAccessed?: Date;
}

export interface PutawayStrategy = 'fixed' | 'random' | 'velocity-based' | 'space-optimized';

export interface SKUProfile {
  sku: string;
  velocity: 'fast' | 'medium' | 'slow';
  dimensions: {
    length: number;
    width: number;
    height: number;
  };
  weight: number;
  abcClass?: 'A' | 'B' | 'C';
  preferredZone?: string;
}

/**
 * Putaway Logic Service
 */
export class PutawayLogicService {
  private warehouseId: string;
  private strategy: PutawayStrategy;

  constructor(warehouseId: string, strategy: PutawayStrategy = 'velocity-based') {
    this.warehouseId = warehouseId;
    this.strategy = strategy;
  }

  /**
   * Suggest putaway location for received items
   */
  suggestPutawayLocation(
    item: InventoryItem,
    skuProfile: SKUProfile,
    availableLocations: LocationMetrics[],
    currentLocation: WarehouseLocation
  ): PutawayTask {
    let suggestedLocation: WarehouseLocation;
    let reason: string;
    let priority: number;

    switch (this.strategy) {
      case 'fixed':
        ({ location: suggestedLocation, reason, priority } = this.fixedLocationStrategy(
          skuProfile,
          availableLocations
        ));
        break;

      case 'random':
        ({ location: suggestedLocation, reason, priority } = this.randomLocationStrategy(
          availableLocations
        ));
        break;

      case 'velocity-based':
        ({ location: suggestedLocation, reason, priority } = this.velocityBasedStrategy(
          skuProfile,
          availableLocations
        ));
        break;

      case 'space-optimized':
        ({ location: suggestedLocation, reason, priority } = this.spaceOptimizedStrategy(
          item,
          availableLocations
        ));
        break;

      default:
        ({ location: suggestedLocation, reason, priority } = this.velocityBasedStrategy(
          skuProfile,
          availableLocations
        ));
    }

    return {
      taskId: `PUT-${Date.now()}-${item.sku}`,
      sku: item.sku,
      quantity: item.quantity,
      currentLocation,
      suggestedLocation,
      reason,
      priority,
      status: 'pending',
    };
  }

  /**
   * Fixed location strategy - each SKU has designated location
   * @private
   */
  private fixedLocationStrategy(
    skuProfile: SKUProfile,
    locations: LocationMetrics[]
  ): { location: WarehouseLocation; reason: string; priority: number } {
    // Find primary location for this SKU
    let targetLocation = locations.find(
      loc => loc.location.zone === skuProfile.preferredZone
    );

    if (!targetLocation || targetLocation.occupancy > 90) {
      // Find overflow location in same zone
      targetLocation = locations.find(
        loc =>
          loc.location.zone === skuProfile.preferredZone && loc.occupancy < 90
      );
    }

    if (!targetLocation) {
      // Use any available location
      targetLocation = locations.find(loc => loc.occupancy < 90);
    }

    if (!targetLocation) {
      throw new Error('No available putaway locations');
    }

    return {
      location: targetLocation.location,
      reason: 'Fixed location assignment',
      priority: 50,
    };
  }

  /**
   * Random location strategy - use any available space
   * @private
   */
  private randomLocationStrategy(
    locations: LocationMetrics[]
  ): { location: WarehouseLocation; reason: string; priority: number } {
    // Filter available locations
    const available = locations.filter(loc => loc.occupancy < 90);

    if (available.length === 0) {
      throw new Error('No available putaway locations');
    }

    // Pick random location
    const randomIndex = Math.floor(Math.random() * available.length);

    return {
      location: available[randomIndex].location,
      reason: 'Random available location',
      priority: 50,
    };
  }

  /**
   * Velocity-based strategy - fast movers in pick locations
   * @private
   */
  private velocityBasedStrategy(
    skuProfile: SKUProfile,
    locations: LocationMetrics[]
  ): { location: WarehouseLocation; reason: string; priority: number } {
    // Filter by velocity zone
    const velocityLocations = locations.filter(
      loc => loc.velocity === skuProfile.velocity && loc.occupancy < 90
    );

    if (velocityLocations.length === 0) {
      // Fall back to any available location
      const available = locations.filter(loc => loc.occupancy < 90);

      if (available.length === 0) {
        throw new Error('No available putaway locations');
      }

      return {
        location: available[0].location,
        reason: `Fallback location (preferred ${skuProfile.velocity} zone full)`,
        priority: 40,
      };
    }

    // For fast movers, prefer pick locations with high accessibility
    if (skuProfile.velocity === 'fast') {
      const pickLocations = velocityLocations.filter(
        loc => loc.location.locationType === 'pick'
      );

      if (pickLocations.length > 0) {
        // Sort by accessibility
        pickLocations.sort((a, b) => b.accessibility - a.accessibility);

        return {
          location: pickLocations[0].location,
          reason: 'Fast mover - accessible pick location',
          priority: 80,
        };
      }
    }

    // For medium/slow movers, use reserve locations
    const reserveLocations = velocityLocations.filter(
      loc => loc.location.locationType === 'reserve'
    );

    if (reserveLocations.length > 0) {
      // Sort by occupancy (prefer partially filled locations)
      reserveLocations.sort((a, b) => b.occupancy - a.occupancy);

      return {
        location: reserveLocations[0].location,
        reason: `${skuProfile.velocity} mover - reserve location`,
        priority: 60,
      };
    }

    return {
      location: velocityLocations[0].location,
      reason: `${skuProfile.velocity} velocity zone`,
      priority: 50,
    };
  }

  /**
   * Space-optimized strategy - maximize space utilization
   * @private
   */
  private spaceOptimizedStrategy(
    item: InventoryItem,
    locations: LocationMetrics[]
  ): { location: WarehouseLocation; reason: string; priority: number } {
    // Filter available locations
    const available = locations.filter(loc => loc.occupancy < 90);

    if (available.length === 0) {
      throw new Error('No available putaway locations');
    }

    // Sort by occupancy (prefer filling partially occupied locations)
    const sorted = [...available].sort((a, b) => b.occupancy - a.occupancy);

    return {
      location: sorted[0].location,
      reason: `Space optimization (${sorted[0].occupancy}% occupied)`,
      priority: 50,
    };
  }

  /**
   * Batch suggest putaway locations
   */
  suggestBatchPutaway(
    items: InventoryItem[],
    skuProfiles: Map<string, SKUProfile>,
    availableLocations: LocationMetrics[],
    receivingLocation: WarehouseLocation
  ): PutawayTask[] {
    const tasks: PutawayTask[] = [];

    for (const item of items) {
      const profile = skuProfiles.get(item.sku);

      if (!profile) {
        console.warn(`No profile found for SKU: ${item.sku}`);
        continue;
      }

      try {
        const task = this.suggestPutawayLocation(
          item,
          profile,
          availableLocations,
          receivingLocation
        );
        tasks.push(task);
      } catch (error) {
        console.error(`Failed to suggest location for ${item.sku}:`, error);
      }
    }

    return tasks;
  }

  /**
   * Optimize putaway path (minimize travel)
   */
  optimizePutawayPath(tasks: PutawayTask[]): PutawayTask[] {
    if (tasks.length <= 1) return tasks;

    const optimized: PutawayTask[] = [];
    const remaining = [...tasks];

    // Start from receiving
    let current = remaining.shift()!;
    optimized.push(current);

    // Nearest neighbor algorithm
    while (remaining.length > 0) {
      let nearestIndex = 0;
      let minDistance = Infinity;

      for (let i = 0; i < remaining.length; i++) {
        const distance = this.calculateDistance(
          current.suggestedLocation,
          remaining[i].suggestedLocation
        );

        if (distance < minDistance) {
          minDistance = distance;
          nearestIndex = i;
        }
      }

      current = remaining.splice(nearestIndex, 1)[0];
      optimized.push(current);
    }

    return optimized;
  }

  /**
   * Calculate distance between locations
   * @private
   */
  private calculateDistance(
    loc1: WarehouseLocation,
    loc2: WarehouseLocation
  ): number {
    if (loc1.coordinates && loc2.coordinates) {
      const dx = loc1.coordinates.x - loc2.coordinates.x;
      const dy = loc1.coordinates.y - loc2.coordinates.y;
      const dz = loc1.coordinates.z - loc2.coordinates.z;
      return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }

    // Aisle-based estimation
    const zoneDiff = loc1.zone === loc2.zone ? 0 : 100;
    const aisleDiff = Math.abs(parseInt(loc1.aisle) - parseInt(loc2.aisle)) * 10;
    const rackDiff = Math.abs(parseInt(loc1.rack) - parseInt(loc2.rack)) * 2;

    return zoneDiff + aisleDiff + rackDiff;
  }

  /**
   * Classify SKU velocity based on historical data
   */
  classifyVelocity(
    picksPerDay: number
  ): 'fast' | 'medium' | 'slow' {
    if (picksPerDay >= 10) return 'fast';
    if (picksPerDay >= 3) return 'medium';
    return 'slow';
  }

  /**
   * ABC classification
   */
  classifyABC(
    annualRevenue: number,
    totalRevenue: number
  ): 'A' | 'B' | 'C' {
    const revenuePercent = (annualRevenue / totalRevenue) * 100;

    if (revenuePercent >= 80) return 'A';
    if (revenuePercent >= 95) return 'B';
    return 'C';
  }

  /**
   * Suggest replenishment from reserve to pick location
   */
  suggestReplenishment(
    sku: string,
    pickLocation: LocationMetrics,
    reserveLocations: LocationMetrics[],
    minQuantity: number
  ): PutawayTask | null {
    // Find reserve locations with this SKU
    const availableReserve = reserveLocations.filter(
      loc => loc.occupancy > 0
    );

    if (availableReserve.length === 0) {
      return null;
    }

    // Use closest reserve location
    const sorted = availableReserve.sort((a, b) => {
      const distA = this.calculateDistance(pickLocation.location, a.location);
      const distB = this.calculateDistance(pickLocation.location, b.location);
      return distA - distB;
    });

    return {
      taskId: `REPL-${Date.now()}-${sku}`,
      sku,
      quantity: minQuantity,
      currentLocation: sorted[0].location,
      suggestedLocation: pickLocation.location,
      reason: 'Pick location replenishment',
      priority: 70,
      status: 'pending',
    };
  }

  /**
   * Get putaway statistics
   */
  getPutawayStats(tasks: PutawayTask[]): {
    totalTasks: number;
    byZone: Map<string, number>;
    byVelocity: Map<string, number>;
    avgPriority: number;
    estimatedTime: number;
  } {
    const byZone = new Map<string, number>();
    const byVelocity = new Map<string, number>();
    let totalPriority = 0;

    for (const task of tasks) {
      const zone = task.suggestedLocation.zone;
      byZone.set(zone, (byZone.get(zone) || 0) + 1);

      const velocity = task.suggestedLocation.locationType || 'unknown';
      byVelocity.set(velocity, (byVelocity.get(velocity) || 0) + 1);

      totalPriority += task.priority;
    }

    // Estimate time (30 seconds per putaway)
    const estimatedTime = Math.ceil((tasks.length * 30) / 60); // minutes

    return {
      totalTasks: tasks.length,
      byZone,
      byVelocity,
      avgPriority: tasks.length > 0 ? totalPriority / tasks.length : 0,
      estimatedTime,
    };
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const putawayService = new PutawayLogicService('WH-NYC', 'velocity-based');
 *
 * // Suggest location for single item
 * const task = putawayService.suggestPutawayLocation(
 *   {
 *     sku: 'WIDGET-001',
 *     quantity: 100,
 *     dimensions: { length: 12, width: 10, height: 8 },
 *     weight: 5
 *   },
 *   {
 *     sku: 'WIDGET-001',
 *     velocity: 'fast',
 *     dimensions: { length: 12, width: 10, height: 8 },
 *     weight: 5,
 *     abcClass: 'A'
 *   },
 *   $json.availableLocations,
 *   $json.receivingLocation
 * );
 *
 * console.log(`Suggested location: ${task.suggestedLocation.locationId}`);
 * console.log(`Reason: ${task.reason}`);
 * console.log(`Priority: ${task.priority}`);
 *
 * // Batch putaway suggestions
 * const skuProfiles = new Map($json.skuProfiles.map(p => [p.sku, p]));
 * const batchTasks = putawayService.suggestBatchPutaway(
 *   $json.receivedItems,
 *   skuProfiles,
 *   $json.availableLocations,
 *   $json.receivingLocation
 * );
 *
 * // Optimize putaway path
 * const optimized = putawayService.optimizePutawayPath(batchTasks);
 *
 * // Get statistics
 * const stats = putawayService.getPutawayStats(optimized);
 * console.log(`Total tasks: ${stats.totalTasks}`);
 * console.log(`Estimated time: ${stats.estimatedTime} minutes`);
 *
 * // Classify velocity
 * const velocity = putawayService.classifyVelocity(15); // 15 picks/day
 * console.log(`Velocity class: ${velocity}`); // 'fast'
 *
 * return { task, batchTasks: optimized, stats };
 */
