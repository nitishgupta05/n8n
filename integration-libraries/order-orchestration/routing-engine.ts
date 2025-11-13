/**
 * Order Routing Decision Engine
 * Determines optimal warehouse for order fulfillment
 */

import { Order, RoutingDecision } from './types';

export interface WarehouseInfo {
  warehouseId: string;
  name: string;
  address: {
    city: string;
    state: string;
    zipCode: string;
    country: string;
    coordinates?: { latitude: number; longitude: number };
  };
  capabilities: string[];
  priority: number;
  operatingHours?: {
    start: string; // HH:MM
    end: string;   // HH:MM
    timezone: string;
  };
  cutoffTime?: string; // HH:MM for same-day processing
  shippingZones?: string[]; // Preferred ZIP prefixes
  maxOrderSize?: number;
  features?: {
    giftWrapping?: boolean;
    sameDay?: boolean;
    nextDay?: boolean;
    hazmat?: boolean;
    refrigerated?: boolean;
  };
}

export interface InventoryAvailability {
  warehouseId: string;
  sku: string;
  available: number;
  leadTimeDays?: number;
}

export type RoutingStrategy =
  | 'nearest'
  | 'cost-optimized'
  | 'fastest'
  | 'inventory-balanced'
  | 'priority-based';

/**
 * Order Routing Engine
 */
export class OrderRoutingEngine {
  private warehouses: Map<string, WarehouseInfo>;
  private defaultStrategy: RoutingStrategy;

  constructor(warehouses: WarehouseInfo[] = [], defaultStrategy: RoutingStrategy = 'nearest') {
    this.warehouses = new Map(warehouses.map(wh => [wh.warehouseId, wh]));
    this.defaultStrategy = defaultStrategy;
  }

  /**
   * Add warehouse to routing engine
   */
  addWarehouse(warehouse: WarehouseInfo): void {
    this.warehouses.set(warehouse.warehouseId, warehouse);
  }

  /**
   * Route order to optimal warehouse
   *
   * @param order - Order to route
   * @param inventory - Available inventory across warehouses
   * @param strategy - Routing strategy (optional, uses default if not provided)
   * @returns Routing decision with warehouse selection
   */
  routeOrder(
    order: Order,
    inventory: InventoryAvailability[],
    strategy?: RoutingStrategy
  ): RoutingDecision {
    const selectedStrategy = strategy || this.defaultStrategy;

    // Filter warehouses that can fulfill the order
    const capableWarehouses = this.getCapableWarehouses(order, inventory);

    if (capableWarehouses.length === 0) {
      throw new Error('No warehouse can fulfill this order');
    }

    // Apply routing strategy
    switch (selectedStrategy) {
      case 'nearest':
        return this.routeToNearest(order, capableWarehouses);
      case 'cost-optimized':
        return this.routeToCostOptimized(order, capableWarehouses);
      case 'fastest':
        return this.routeToFastest(order, capableWarehouses);
      case 'inventory-balanced':
        return this.routeToBalanced(order, capableWarehouses, inventory);
      case 'priority-based':
        return this.routeToPriority(order, capableWarehouses);
      default:
        return this.routeToNearest(order, capableWarehouses);
    }
  }

  /**
   * Get warehouses capable of fulfilling the order
   * @private
   */
  private getCapableWarehouses(
    order: Order,
    inventory: InventoryAvailability[]
  ): WarehouseInfo[] {
    const capable: WarehouseInfo[] = [];

    for (const [warehouseId, warehouse] of this.warehouses) {
      // Check if warehouse has all required SKUs
      const canFulfill = order.lineItems.every(lineItem => {
        const inv = inventory.find(
          i => i.warehouseId === warehouseId && i.sku === lineItem.sku
        );
        return inv && inv.available >= lineItem.quantity;
      });

      if (canFulfill) {
        // Check special requirements
        if (this.meetsSpecialRequirements(order, warehouse)) {
          capable.push(warehouse);
        }
      }
    }

    return capable;
  }

  /**
   * Check if warehouse meets special order requirements
   * @private
   */
  private meetsSpecialRequirements(order: Order, warehouse: WarehouseInfo): boolean {
    // Check for special handling requirements
    if (order.metadata?.requiresGiftWrapping && !warehouse.features?.giftWrapping) {
      return false;
    }

    if (order.metadata?.requiresRefrigeration && !warehouse.features?.refrigerated) {
      return false;
    }

    if (order.metadata?.containsHazmat && !warehouse.features?.hazmat) {
      return false;
    }

    // Check order size limits
    if (warehouse.maxOrderSize) {
      const totalItems = order.lineItems.reduce((sum, item) => sum + item.quantity, 0);
      if (totalItems > warehouse.maxOrderSize) {
        return false;
      }
    }

    return true;
  }

  /**
   * Route to nearest warehouse
   * @private
   */
  private routeToNearest(order: Order, warehouses: WarehouseInfo[]): RoutingDecision {
    let nearest: WarehouseInfo | null = null;
    let minDistance = Infinity;

    for (const warehouse of warehouses) {
      const distance = this.calculateDistance(
        warehouse.address.zipCode,
        order.shippingAddress.zipCode
      );

      if (distance < minDistance) {
        minDistance = distance;
        nearest = warehouse;
      }
    }

    if (!nearest) {
      throw new Error('Could not determine nearest warehouse');
    }

    return {
      warehouseId: nearest.warehouseId,
      reason: `Nearest warehouse (${minDistance.toFixed(0)} miles)`,
      score: 100 - minDistance / 10,
      estimatedDays: this.estimateDeliveryDays(minDistance),
    };
  }

  /**
   * Route to cost-optimized warehouse
   * @private
   */
  private routeToCostOptimized(order: Order, warehouses: WarehouseInfo[]): RoutingDecision {
    let bestWarehouse: WarehouseInfo | null = null;
    let lowestCost = Infinity;

    for (const warehouse of warehouses) {
      const distance = this.calculateDistance(
        warehouse.address.zipCode,
        order.shippingAddress.zipCode
      );

      // Estimate shipping cost
      const shippingCost = this.estimateShippingCost(order, distance);

      // Factor in warehouse priority (lower priority = higher cost penalty)
      const priorityAdjustment = (10 - warehouse.priority) * 2;
      const totalCost = shippingCost + priorityAdjustment;

      if (totalCost < lowestCost) {
        lowestCost = totalCost;
        bestWarehouse = warehouse;
      }
    }

    if (!bestWarehouse) {
      throw new Error('Could not determine cost-optimized warehouse');
    }

    return {
      warehouseId: bestWarehouse.warehouseId,
      reason: `Most cost-effective option`,
      score: Math.max(0, 100 - lowestCost),
      estimatedCost: lowestCost,
    };
  }

  /**
   * Route to fastest delivery warehouse
   * @private
   */
  private routeToFastest(order: Order, warehouses: WarehouseInfo[]): RoutingDecision {
    let fastest: WarehouseInfo | null = null;
    let minDays = Infinity;

    const now = new Date();
    const currentHour = now.getHours();
    const currentMinute = now.getMinutes();
    const currentTime = currentHour * 60 + currentMinute;

    for (const warehouse of warehouses) {
      const distance = this.calculateDistance(
        warehouse.address.zipCode,
        order.shippingAddress.zipCode
      );

      let estimatedDays = this.estimateDeliveryDays(distance);

      // Check if order can be processed today
      if (warehouse.cutoffTime) {
        const [cutoffHour, cutoffMinute] = warehouse.cutoffTime.split(':').map(Number);
        const cutoffMinutes = cutoffHour * 60 + cutoffMinute;

        if (currentTime > cutoffMinutes) {
          estimatedDays += 1; // Missed cutoff, add a day
        }
      }

      // Bonus for same-day/next-day capabilities
      if (warehouse.features?.sameDay && distance < 50) {
        estimatedDays = 0;
      } else if (warehouse.features?.nextDay && distance < 500) {
        estimatedDays = Math.min(estimatedDays, 1);
      }

      if (estimatedDays < minDays) {
        minDays = estimatedDays;
        fastest = warehouse;
      }
    }

    if (!fastest) {
      throw new Error('Could not determine fastest warehouse');
    }

    return {
      warehouseId: fastest.warehouseId,
      reason: `Fastest delivery option (${minDays} days)`,
      score: Math.max(0, 100 - minDays * 10),
      estimatedDays: minDays,
    };
  }

  /**
   * Route to balance inventory across warehouses
   * @private
   */
  private routeToBalanced(
    order: Order,
    warehouses: WarehouseInfo[],
    inventory: InventoryAvailability[]
  ): RoutingDecision {
    let bestWarehouse: WarehouseInfo | null = null;
    let highestScore = -Infinity;

    for (const warehouse of warehouses) {
      // Calculate inventory utilization
      const warehouseInventory = inventory.filter(i => i.warehouseId === warehouse.warehouseId);
      const utilizationScore = this.calculateUtilizationScore(order, warehouseInventory);

      // Factor in distance
      const distance = this.calculateDistance(
        warehouse.address.zipCode,
        order.shippingAddress.zipCode
      );
      const distanceScore = Math.max(0, 100 - distance / 10);

      // Combined score
      const totalScore = utilizationScore * 0.6 + distanceScore * 0.4;

      if (totalScore > highestScore) {
        highestScore = totalScore;
        bestWarehouse = warehouse;
      }
    }

    if (!bestWarehouse) {
      throw new Error('Could not determine balanced warehouse');
    }

    return {
      warehouseId: bestWarehouse.warehouseId,
      reason: 'Optimal inventory balance',
      score: highestScore,
    };
  }

  /**
   * Route based on warehouse priority
   * @private
   */
  private routeToPriority(order: Order, warehouses: WarehouseInfo[]): RoutingDecision {
    const sorted = [...warehouses].sort((a, b) => b.priority - a.priority);
    const best = sorted[0];

    return {
      warehouseId: best.warehouseId,
      reason: `Priority warehouse (level ${best.priority})`,
      score: best.priority * 10,
    };
  }

  /**
   * Calculate distance between ZIP codes
   * @private
   */
  private calculateDistance(zip1: string, zip2: string): number {
    // Simple ZIP-based distance estimation (first 3 digits)
    const z1 = parseInt(zip1.substring(0, 3));
    const z2 = parseInt(zip2.substring(0, 3));
    return Math.abs(z1 - z2) * 10; // Rough miles estimate
  }

  /**
   * Estimate delivery days based on distance
   * @private
   */
  private estimateDeliveryDays(distance: number): number {
    if (distance < 100) return 1;
    if (distance < 500) return 2;
    if (distance < 1000) return 3;
    if (distance < 2000) return 4;
    return 5;
  }

  /**
   * Estimate shipping cost
   * @private
   */
  private estimateShippingCost(order: Order, distance: number): number {
    const totalWeight = order.lineItems.reduce((sum, item) => sum + item.quantity, 0);
    const baseRate = 5.0;
    const perMileRate = 0.05;
    const perItemRate = 0.5;

    return baseRate + distance * perMileRate + totalWeight * perItemRate;
  }

  /**
   * Calculate inventory utilization score
   * @private
   */
  private calculateUtilizationScore(
    order: Order,
    inventory: InventoryAvailability[]
  ): number {
    let totalScore = 0;
    let itemCount = 0;

    for (const lineItem of order.lineItems) {
      const inv = inventory.find(i => i.sku === lineItem.sku);
      if (inv) {
        // Prefer warehouses with moderate inventory (not too high, not too low)
        const utilizationRatio = lineItem.quantity / inv.available;
        const idealRatio = 0.3; // 30% utilization is optimal
        const score = 100 - Math.abs(utilizationRatio - idealRatio) * 200;
        totalScore += Math.max(0, score);
        itemCount++;
      }
    }

    return itemCount > 0 ? totalScore / itemCount : 0;
  }

  /**
   * Get routing recommendations (multiple options)
   */
  getRoutingRecommendations(
    order: Order,
    inventory: InventoryAvailability[],
    strategies: RoutingStrategy[] = ['nearest', 'cost-optimized', 'fastest']
  ): RoutingDecision[] {
    const recommendations: RoutingDecision[] = [];

    for (const strategy of strategies) {
      try {
        const decision = this.routeOrder(order, inventory, strategy);
        recommendations.push(decision);
      } catch (error) {
        // Skip strategies that can't fulfill the order
      }
    }

    // Sort by score
    return recommendations.sort((a, b) => b.score - a.score);
  }

  /**
   * Validate routing decision
   */
  validateRouting(
    order: Order,
    decision: RoutingDecision,
    inventory: InventoryAvailability[]
  ): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Check warehouse exists
    const warehouse = this.warehouses.get(decision.warehouseId);
    if (!warehouse) {
      errors.push(`Warehouse ${decision.warehouseId} not found`);
      return { valid: false, errors };
    }

    // Check inventory availability
    for (const lineItem of order.lineItems) {
      const inv = inventory.find(
        i => i.warehouseId === decision.warehouseId && i.sku === lineItem.sku
      );

      if (!inv || inv.available < lineItem.quantity) {
        errors.push(
          `Insufficient inventory for SKU ${lineItem.sku} at warehouse ${decision.warehouseId}`
        );
      }
    }

    // Check special requirements
    if (!this.meetsSpecialRequirements(order, warehouse)) {
      errors.push(`Warehouse ${decision.warehouseId} cannot meet special requirements`);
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
 * const routingEngine = new OrderRoutingEngine([
 *   {
 *     warehouseId: 'WH-NYC',
 *     name: 'New York Warehouse',
 *     address: { city: 'New York', state: 'NY', zipCode: '10001', country: 'US' },
 *     capabilities: ['standard', 'express'],
 *     priority: 10,
 *     cutoffTime: '15:00',
 *     features: { giftWrapping: true, nextDay: true }
 *   },
 *   {
 *     warehouseId: 'WH-LA',
 *     name: 'Los Angeles Warehouse',
 *     address: { city: 'Los Angeles', state: 'CA', zipCode: '90001', country: 'US' },
 *     capabilities: ['standard', 'express', 'refrigerated'],
 *     priority: 8,
 *     features: { refrigerated: true }
 *   }
 * ], 'cost-optimized');
 *
 * // Route order
 * const decision = routingEngine.routeOrder(
 *   $json.order,
 *   $json.inventory,
 *   'fastest'
 * );
 *
 * console.log(`Route to: ${decision.warehouseId}`);
 * console.log(`Reason: ${decision.reason}`);
 * console.log(`Score: ${decision.score}`);
 *
 * // Get multiple recommendations
 * const recommendations = routingEngine.getRoutingRecommendations(
 *   $json.order,
 *   $json.inventory
 * );
 *
 * return { decision, recommendations };
 */
