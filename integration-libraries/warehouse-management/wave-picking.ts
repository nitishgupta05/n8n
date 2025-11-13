/**
 * Wave Picking Algorithm
 * Groups orders into waves for efficient batch picking
 */

import { Wave, PickList, PickTask } from './types';
import { PickListGenerator, Order, InventoryLocation } from './pick-list-generator';

export interface WaveConfig {
  maxOrdersPerWave?: number;
  maxItemsPerWave?: number;
  waveWindow?: number; // minutes between waves
  cutoffTime?: string; // HH:MM format
  groupBy?: 'carrier' | 'zone' | 'priority' | 'shipMethod';
}

export interface OrderWithMetadata extends Order {
  carrier?: string;
  shippingMethod?: string;
  zone?: string;
  shipByDate?: Date;
}

/**
 * Wave Picking Service
 */
export class WavePickingService {
  private warehouseId: string;
  private config: WaveConfig;
  private pickListGenerator: PickListGenerator;

  constructor(warehouseId: string, config: WaveConfig = {}) {
    this.warehouseId = warehouseId;
    this.config = {
      maxOrdersPerWave: 50,
      maxItemsPerWave: 500,
      waveWindow: 60,
      ...config,
    };
    this.pickListGenerator = new PickListGenerator(warehouseId);
  }

  /**
   * Create waves from orders
   */
  createWaves(
    orders: OrderWithMetadata[],
    inventory: InventoryLocation[]
  ): Wave[] {
    // Group orders based on configuration
    const groupedOrders = this.groupOrders(orders);

    const waves: Wave[] = [];
    let waveNumber = 1;

    for (const [groupKey, groupOrders] of groupedOrders) {
      // Split group into waves based on size constraints
      const groupWaves = this.splitIntoWaves(groupOrders, groupKey, waveNumber);

      for (const wave of groupWaves) {
        // Generate pick lists for wave
        wave.pickLists = this.generateWavePickLists(wave.orders, orders, inventory);

        // Calculate totals
        wave.totalItems = wave.pickLists.reduce(
          (sum, pl) => sum + pl.totalItems,
          0
        );

        waves.push(wave);
        waveNumber++;
      }
    }

    return waves;
  }

  /**
   * Group orders based on configuration
   * @private
   */
  private groupOrders(
    orders: OrderWithMetadata[]
  ): Map<string, OrderWithMetadata[]> {
    const groups = new Map<string, OrderWithMetadata[]>();

    for (const order of orders) {
      let groupKey = 'default';

      switch (this.config.groupBy) {
        case 'carrier':
          groupKey = order.carrier || 'unknown';
          break;
        case 'zone':
          groupKey = order.zone || 'unknown';
          break;
        case 'priority':
          groupKey = order.priority || 'normal';
          break;
        case 'shipMethod':
          groupKey = order.shippingMethod || 'standard';
          break;
      }

      if (!groups.has(groupKey)) {
        groups.set(groupKey, []);
      }

      groups.get(groupKey)!.push(order);
    }

    return groups;
  }

  /**
   * Split orders into waves based on size constraints
   * @private
   */
  private splitIntoWaves(
    orders: OrderWithMetadata[],
    groupKey: string,
    startWaveNumber: number
  ): Wave[] {
    const waves: Wave[] = [];
    let currentWave: Wave | null = null;
    let currentOrderCount = 0;
    let currentItemCount = 0;
    let waveNumber = startWaveNumber;

    // Sort by priority
    const sortedOrders = [...orders].sort((a, b) => {
      const priorityOrder = { urgent: 0, high: 1, normal: 2, low: 3 };
      const aPriority = priorityOrder[a.priority || 'normal'];
      const bPriority = priorityOrder[b.priority || 'normal'];
      return aPriority - bPriority;
    });

    for (const order of sortedOrders) {
      const orderItemCount = order.lineItems.reduce(
        (sum, item) => sum + item.quantity,
        0
      );

      // Check if we need to start a new wave
      if (
        !currentWave ||
        currentOrderCount >= (this.config.maxOrdersPerWave || 50) ||
        currentItemCount + orderItemCount > (this.config.maxItemsPerWave || 500)
      ) {
        if (currentWave) {
          waves.push(currentWave);
        }

        currentWave = {
          waveId: `WAVE-${this.warehouseId}-${waveNumber++}`,
          warehouseId: this.warehouseId,
          orders: [],
          pickLists: [],
          totalOrders: 0,
          totalItems: 0,
          status: 'planning',
        };

        currentOrderCount = 0;
        currentItemCount = 0;
      }

      currentWave.orders.push(order.orderId);
      currentOrderCount++;
      currentItemCount += orderItemCount;
    }

    if (currentWave && currentWave.orders.length > 0) {
      waves.push(currentWave);
    }

    // Set metadata
    for (const wave of waves) {
      wave.totalOrders = wave.orders.length;
      if (this.config.groupBy === 'carrier') {
        wave.carrier = groupKey;
      } else if (this.config.groupBy === 'shipMethod') {
        wave.shippingMethod = groupKey;
      }
    }

    return waves;
  }

  /**
   * Generate pick lists for wave
   * @private
   */
  private generateWavePickLists(
    orderIds: string[],
    allOrders: OrderWithMetadata[],
    inventory: InventoryLocation[]
  ): PickList[] {
    const pickLists: PickList[] = [];

    for (const orderId of orderIds) {
      const order = allOrders.find(o => o.orderId === orderId);
      if (!order) continue;

      try {
        const pickList = this.pickListGenerator.generatePickList(order, inventory);
        pickLists.push(pickList);
      } catch (error) {
        console.error(`Failed to generate pick list for ${orderId}:`, error);
      }
    }

    return pickLists;
  }

  /**
   * Release wave for picking
   */
  releaseWave(wave: Wave): Wave {
    if (wave.status !== 'planning') {
      throw new Error(`Wave ${wave.waveId} is not in planning status`);
    }

    wave.status = 'released';
    wave.releaseTime = new Date();

    // Update pick list statuses
    for (const pickList of wave.pickLists) {
      pickList.status = 'in_progress';
    }

    return wave;
  }

  /**
   * Schedule wave releases
   */
  scheduleWaves(waves: Wave[]): Wave[] {
    const scheduledWaves = [...waves];
    const now = new Date();

    for (let i = 0; i < scheduledWaves.length; i++) {
      const wave = scheduledWaves[i];

      // Schedule release time based on wave window
      const releaseTime = new Date(
        now.getTime() + i * (this.config.waveWindow || 60) * 60000
      );

      wave.releaseTime = releaseTime;

      // Set cutoff time if configured
      if (this.config.cutoffTime) {
        const [hours, minutes] = this.config.cutoffTime.split(':').map(Number);
        const cutoff = new Date(releaseTime);
        cutoff.setHours(hours, minutes, 0, 0);

        if (cutoff < releaseTime) {
          // Move to next day
          cutoff.setDate(cutoff.getDate() + 1);
        }

        wave.cutoffTime = cutoff;
      }
    }

    return scheduledWaves;
  }

  /**
   * Optimize wave by consolidating similar SKUs
   */
  optimizeWave(wave: Wave): Wave {
    // Create a map of SKU to tasks across all pick lists
    const skuTaskMap = new Map<string, PickTask[]>();

    for (const pickList of wave.pickLists) {
      for (const task of pickList.tasks) {
        if (!skuTaskMap.has(task.sku)) {
          skuTaskMap.set(task.sku, []);
        }
        skuTaskMap.get(task.sku)!.push(task);
      }
    }

    // For SKUs that appear in multiple orders, optimize picking sequence
    for (const [sku, tasks] of skuTaskMap) {
      if (tasks.length > 1) {
        // Sort tasks by location to minimize travel
        tasks.sort((a, b) => {
          const aPath = `${a.location.zone}-${a.location.aisle}-${a.location.rack}`;
          const bPath = `${b.location.zone}-${b.location.aisle}-${b.location.rack}`;
          return aPath.localeCompare(bPath);
        });
      }
    }

    return wave;
  }

  /**
   * Get wave statistics
   */
  getWaveStats(wave: Wave): {
    totalOrders: number;
    totalItems: number;
    totalPickLists: number;
    avgItemsPerOrder: number;
    estimatedTotalTime: number;
    zones: Set<string>;
    uniqueSkus: Set<string>;
  } {
    const zones = new Set<string>();
    const uniqueSkus = new Set<string>();
    let estimatedTotalTime = 0;

    for (const pickList of wave.pickLists) {
      estimatedTotalTime += pickList.estimatedTime || 0;

      for (const task of pickList.tasks) {
        zones.add(task.location.zone);
        uniqueSkus.add(task.sku);
      }
    }

    return {
      totalOrders: wave.totalOrders,
      totalItems: wave.totalItems,
      totalPickLists: wave.pickLists.length,
      avgItemsPerOrder: wave.totalOrders > 0 ? wave.totalItems / wave.totalOrders : 0,
      estimatedTotalTime,
      zones,
      uniqueSkus,
    };
  }

  /**
   * Balance waves to distribute workload evenly
   */
  balanceWaves(waves: Wave[]): Wave[] {
    if (waves.length <= 1) return waves;

    // Calculate average items per wave
    const totalItems = waves.reduce((sum, w) => sum + w.totalItems, 0);
    const avgItems = totalItems / waves.length;
    const tolerance = avgItems * 0.2; // 20% tolerance

    // Rebalance if needed
    const balanced = [...waves];
    let changed = true;

    while (changed) {
      changed = false;

      for (let i = 0; i < balanced.length - 1; i++) {
        const currentWave = balanced[i];
        const nextWave = balanced[i + 1];

        // If current wave is too large and next is too small
        if (
          currentWave.totalItems > avgItems + tolerance &&
          nextWave.totalItems < avgItems - tolerance
        ) {
          // Move smallest order from current to next
          const smallestOrderId = this.findSmallestOrder(currentWave);

          if (smallestOrderId) {
            const orderIndex = currentWave.orders.indexOf(smallestOrderId);
            if (orderIndex >= 0) {
              currentWave.orders.splice(orderIndex, 1);
              nextWave.orders.push(smallestOrderId);

              // Recalculate totals
              this.recalculateWaveTotals(currentWave);
              this.recalculateWaveTotals(nextWave);

              changed = true;
            }
          }
        }
      }
    }

    return balanced;
  }

  /**
   * Find smallest order in wave
   * @private
   */
  private findSmallestOrder(wave: Wave): string | null {
    let smallestOrder: string | null = null;
    let smallestSize = Infinity;

    for (const orderId of wave.orders) {
      const pickList = wave.pickLists.find(pl => pl.orderId === orderId);
      if (pickList && pickList.totalItems < smallestSize) {
        smallestSize = pickList.totalItems;
        smallestOrder = orderId;
      }
    }

    return smallestOrder;
  }

  /**
   * Recalculate wave totals
   * @private
   */
  private recalculateWaveTotals(wave: Wave): void {
    wave.totalOrders = wave.orders.length;
    wave.totalItems = wave.pickLists
      .filter(pl => wave.orders.includes(pl.orderId))
      .reduce((sum, pl) => sum + pl.totalItems, 0);
  }

  /**
   * Merge small waves
   */
  mergeSmallWaves(waves: Wave[], minItemsThreshold: number = 100): Wave[] {
    const merged: Wave[] = [];
    let currentMerge: Wave | null = null;

    for (const wave of waves) {
      if (wave.totalItems < minItemsThreshold) {
        if (!currentMerge) {
          currentMerge = { ...wave };
        } else {
          // Merge into current
          currentMerge.orders.push(...wave.orders);
          currentMerge.pickLists.push(...wave.pickLists);
          currentMerge.totalOrders += wave.totalOrders;
          currentMerge.totalItems += wave.totalItems;
          currentMerge.waveId = `${currentMerge.waveId}+${wave.waveId}`;
        }

        // If merged wave is now large enough, add to results
        if (currentMerge.totalItems >= minItemsThreshold) {
          merged.push(currentMerge);
          currentMerge = null;
        }
      } else {
        // Add any pending merge
        if (currentMerge) {
          merged.push(currentMerge);
          currentMerge = null;
        }
        // Add current wave
        merged.push(wave);
      }
    }

    // Add any remaining merge
    if (currentMerge) {
      merged.push(currentMerge);
    }

    return merged;
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const waveService = new WavePickingService('WH-NYC', {
 *   maxOrdersPerWave: 30,
 *   maxItemsPerWave: 300,
 *   waveWindow: 60,
 *   cutoffTime: '14:00',
 *   groupBy: 'carrier'
 * });
 *
 * // Create waves from orders
 * const waves = waveService.createWaves($json.orders, $json.inventory);
 *
 * console.log(`Created ${waves.length} waves`);
 *
 * // Get statistics for each wave
 * for (const wave of waves) {
 *   const stats = waveService.getWaveStats(wave);
 *   console.log(`Wave ${wave.waveId}:`);
 *   console.log(`  Orders: ${stats.totalOrders}`);
 *   console.log(`  Items: ${stats.totalItems}`);
 *   console.log(`  Unique SKUs: ${stats.uniqueSkus.size}`);
 *   console.log(`  Est. time: ${stats.estimatedTotalTime} min`);
 * }
 *
 * // Schedule wave releases
 * const scheduled = waveService.scheduleWaves(waves);
 *
 * // Balance waves
 * const balanced = waveService.balanceWaves(scheduled);
 *
 * // Release first wave
 * const released = waveService.releaseWave(balanced[0]);
 * console.log(`Released wave ${released.waveId} at ${released.releaseTime}`);
 *
 * return { waves: balanced, stats: balanced.map(w => waveService.getWaveStats(w)) };
 */
