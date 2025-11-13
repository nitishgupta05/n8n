/**
 * Multi-Warehouse Allocation Algorithm
 * Optimizes order fulfillment across multiple warehouse locations
 */

import { InventoryItem, WarehouseAllocation, AllocationStrategy } from './types';

export interface WarehouseLocation {
  warehouseId: string;
  address: {
    city: string;
    state: string;
    zipCode: string;
    country: string;
  };
  coordinates?: {
    latitude: number;
    longitude: number;
  };
  priority?: number; // Higher = more preferred
  shippingCostFactor?: number; // Multiplier for shipping cost
}

export interface AllocationRequest {
  sku: string;
  quantity: number;
  destinationZip: string;
  destinationCoordinates?: {
    latitude: number;
    longitude: number;
  };
}

export interface AllocationResult {
  sku: string;
  requestedQuantity: number;
  allocations: WarehouseAllocation[];
  fullyAllocated: boolean;
  unallocatedQuantity: number;
  totalEstimatedCost?: number;
}

/**
 * Multi-Warehouse Allocation Service
 */
export class WarehouseAllocationService {
  private warehouses: Map<string, WarehouseLocation>;

  constructor(warehouses: WarehouseLocation[] = []) {
    this.warehouses = new Map(warehouses.map(wh => [wh.warehouseId, wh]));
  }

  /**
   * Add or update warehouse location
   */
  addWarehouse(warehouse: WarehouseLocation): void {
    this.warehouses.set(warehouse.warehouseId, warehouse);
  }

  /**
   * Allocate inventory using specified strategy
   *
   * @param request - Allocation request
   * @param inventory - Available inventory across warehouses
   * @param strategy - Allocation strategy to use
   * @returns Allocation result
   */
  allocate(
    request: AllocationRequest,
    inventory: InventoryItem[],
    strategy: AllocationStrategy = 'nearest'
  ): AllocationResult {
    // Filter inventory for the requested SKU
    const availableInventory = inventory.filter(
      item => item.sku === request.sku && this.getAvailableQuantity(item) > 0
    );

    if (availableInventory.length === 0) {
      return {
        sku: request.sku,
        requestedQuantity: request.quantity,
        allocations: [],
        fullyAllocated: false,
        unallocatedQuantity: request.quantity,
      };
    }

    // Apply allocation strategy
    let allocations: WarehouseAllocation[];
    switch (strategy) {
      case 'nearest':
        allocations = this.allocateNearest(request, availableInventory);
        break;
      case 'cost-optimized':
        allocations = this.allocateCostOptimized(request, availableInventory);
        break;
      case 'balanced':
        allocations = this.allocateBalanced(request, availableInventory);
        break;
      case 'priority':
        allocations = this.allocateByPriority(request, availableInventory);
        break;
      default:
        allocations = this.allocateNearest(request, availableInventory);
    }

    // Calculate totals
    const allocatedQuantity = allocations.reduce((sum, a) => sum + a.quantity, 0);
    const totalCost = allocations.reduce(
      (sum, a) => sum + (a.estimatedShippingCost || 0),
      0
    );

    return {
      sku: request.sku,
      requestedQuantity: request.quantity,
      allocations,
      fullyAllocated: allocatedQuantity >= request.quantity,
      unallocatedQuantity: Math.max(0, request.quantity - allocatedQuantity),
      totalEstimatedCost: totalCost > 0 ? totalCost : undefined,
    };
  }

  /**
   * Allocate from nearest warehouse first
   * @private
   */
  private allocateNearest(
    request: AllocationRequest,
    inventory: InventoryItem[]
  ): WarehouseAllocation[] {
    const allocations: WarehouseAllocation[] = [];
    let remainingQuantity = request.quantity;

    // Sort by distance
    const sortedInventory = this.sortByDistance(inventory, request);

    for (const item of sortedInventory) {
      if (remainingQuantity <= 0) break;

      const available = this.getAvailableQuantity(item);
      const allocateQty = Math.min(available, remainingQuantity);

      if (allocateQty > 0) {
        const warehouse = this.warehouses.get(item.warehouseId);
        const distance = this.calculateDistance(item.warehouseId, request);

        allocations.push({
          warehouseId: item.warehouseId,
          quantity: allocateQty,
          priority: warehouse?.priority || 0,
          distance,
          estimatedShippingCost: this.estimateShippingCost(
            allocateQty,
            distance,
            warehouse?.shippingCostFactor
          ),
        });

        remainingQuantity -= allocateQty;
      }
    }

    return allocations;
  }

  /**
   * Allocate to minimize total shipping cost
   * @private
   */
  private allocateCostOptimized(
    request: AllocationRequest,
    inventory: InventoryItem[]
  ): WarehouseAllocation[] {
    const allocations: WarehouseAllocation[] = [];
    let remainingQuantity = request.quantity;

    // Calculate cost for each warehouse and sort
    const warehouseCosts = inventory.map(item => {
      const warehouse = this.warehouses.get(item.warehouseId);
      const distance = this.calculateDistance(item.warehouseId, request);
      const available = this.getAvailableQuantity(item);

      return {
        item,
        available,
        distance,
        costPerUnit: this.estimateShippingCost(
          1,
          distance,
          warehouse?.shippingCostFactor
        ),
      };
    });

    // Sort by cost per unit
    warehouseCosts.sort((a, b) => a.costPerUnit - b.costPerUnit);

    for (const { item, available, distance, costPerUnit } of warehouseCosts) {
      if (remainingQuantity <= 0) break;

      const allocateQty = Math.min(available, remainingQuantity);

      if (allocateQty > 0) {
        const warehouse = this.warehouses.get(item.warehouseId);

        allocations.push({
          warehouseId: item.warehouseId,
          quantity: allocateQty,
          priority: warehouse?.priority || 0,
          distance,
          estimatedShippingCost: costPerUnit * allocateQty,
        });

        remainingQuantity -= allocateQty;
      }
    }

    return allocations;
  }

  /**
   * Allocate evenly across warehouses (load balancing)
   * @private
   */
  private allocateBalanced(
    request: AllocationRequest,
    inventory: InventoryItem[]
  ): WarehouseAllocation[] {
    const allocations: WarehouseAllocation[] = [];

    // Calculate total available
    const totalAvailable = inventory.reduce(
      (sum, item) => sum + this.getAvailableQuantity(item),
      0
    );

    const quantityToAllocate = Math.min(request.quantity, totalAvailable);

    // Distribute proportionally
    for (const item of inventory) {
      const available = this.getAvailableQuantity(item);
      if (available === 0) continue;

      const proportion = available / totalAvailable;
      const allocateQty = Math.floor(quantityToAllocate * proportion);

      if (allocateQty > 0) {
        const warehouse = this.warehouses.get(item.warehouseId);
        const distance = this.calculateDistance(item.warehouseId, request);

        allocations.push({
          warehouseId: item.warehouseId,
          quantity: allocateQty,
          priority: warehouse?.priority || 0,
          distance,
          estimatedShippingCost: this.estimateShippingCost(
            allocateQty,
            distance,
            warehouse?.shippingCostFactor
          ),
        });
      }
    }

    // Handle remainder
    const allocated = allocations.reduce((sum, a) => sum + a.quantity, 0);
    if (allocated < quantityToAllocate) {
      const remainder = quantityToAllocate - allocated;
      if (allocations.length > 0) {
        allocations[0].quantity += remainder;
        allocations[0].estimatedShippingCost = this.estimateShippingCost(
          allocations[0].quantity,
          allocations[0].distance || 0
        );
      }
    }

    return allocations;
  }

  /**
   * Allocate by warehouse priority
   * @private
   */
  private allocateByPriority(
    request: AllocationRequest,
    inventory: InventoryItem[]
  ): WarehouseAllocation[] {
    const allocations: WarehouseAllocation[] = [];
    let remainingQuantity = request.quantity;

    // Sort by warehouse priority (descending)
    const sortedInventory = [...inventory].sort((a, b) => {
      const priorityA = this.warehouses.get(a.warehouseId)?.priority || 0;
      const priorityB = this.warehouses.get(b.warehouseId)?.priority || 0;
      return priorityB - priorityA;
    });

    for (const item of sortedInventory) {
      if (remainingQuantity <= 0) break;

      const available = this.getAvailableQuantity(item);
      const allocateQty = Math.min(available, remainingQuantity);

      if (allocateQty > 0) {
        const warehouse = this.warehouses.get(item.warehouseId);
        const distance = this.calculateDistance(item.warehouseId, request);

        allocations.push({
          warehouseId: item.warehouseId,
          quantity: allocateQty,
          priority: warehouse?.priority || 0,
          distance,
          estimatedShippingCost: this.estimateShippingCost(
            allocateQty,
            distance,
            warehouse?.shippingCostFactor
          ),
        });

        remainingQuantity -= allocateQty;
      }
    }

    return allocations;
  }

  /**
   * Get available quantity (on-hand minus reserved)
   * @private
   */
  private getAvailableQuantity(item: InventoryItem): number {
    return Math.max(0, item.quantityOnHand - item.quantityReserved);
  }

  /**
   * Sort inventory by distance to destination
   * @private
   */
  private sortByDistance(
    inventory: InventoryItem[],
    request: AllocationRequest
  ): InventoryItem[] {
    return [...inventory].sort((a, b) => {
      const distA = this.calculateDistance(a.warehouseId, request);
      const distB = this.calculateDistance(b.warehouseId, request);
      return distA - distB;
    });
  }

  /**
   * Calculate distance between warehouse and destination
   * Uses Haversine formula if coordinates available, otherwise ZIP-based estimation
   * @private
   */
  private calculateDistance(warehouseId: string, request: AllocationRequest): number {
    const warehouse = this.warehouses.get(warehouseId);
    if (!warehouse) return Infinity;

    // Use coordinates if available
    if (warehouse.coordinates && request.destinationCoordinates) {
      return this.haversineDistance(
        warehouse.coordinates.latitude,
        warehouse.coordinates.longitude,
        request.destinationCoordinates.latitude,
        request.destinationCoordinates.longitude
      );
    }

    // Fallback to ZIP code estimation (first 3 digits)
    const warehouseZip = parseInt(warehouse.address.zipCode.substring(0, 3));
    const destZip = parseInt(request.destinationZip.substring(0, 3));
    return Math.abs(warehouseZip - destZip) * 10; // Rough estimation
  }

  /**
   * Calculate distance using Haversine formula
   * @private
   */
  private haversineDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 3959; // Earth's radius in miles
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) *
        Math.cos(this.toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * Convert degrees to radians
   * @private
   */
  private toRad(degrees: number): number {
    return (degrees * Math.PI) / 180;
  }

  /**
   * Estimate shipping cost based on quantity and distance
   * @private
   */
  private estimateShippingCost(
    quantity: number,
    distance: number,
    costFactor: number = 1.0
  ): number {
    // Simple cost model: base rate + distance rate + quantity rate
    const baseRate = 5.0;
    const perMileRate = 0.1;
    const perUnitRate = 0.5;

    return (baseRate + distance * perMileRate + quantity * perUnitRate) * costFactor;
  }

  /**
   * Batch allocate multiple line items
   */
  batchAllocate(
    requests: AllocationRequest[],
    inventory: InventoryItem[],
    strategy: AllocationStrategy = 'nearest'
  ): AllocationResult[] {
    return requests.map(request => this.allocate(request, inventory, strategy));
  }

  /**
   * Get allocation summary statistics
   */
  getAllocationSummary(results: AllocationResult[]): {
    totalRequested: number;
    totalAllocated: number;
    totalUnallocated: number;
    fulfillmentRate: number;
    warehouseUtilization: Map<string, number>;
  } {
    const totalRequested = results.reduce((sum, r) => sum + r.requestedQuantity, 0);
    const totalAllocated = results.reduce(
      (sum, r) => sum + r.requestedQuantity - r.unallocatedQuantity,
      0
    );
    const totalUnallocated = totalRequested - totalAllocated;
    const fulfillmentRate = totalRequested > 0 ? (totalAllocated / totalRequested) * 100 : 0;

    // Calculate warehouse utilization
    const warehouseUtilization = new Map<string, number>();
    for (const result of results) {
      for (const allocation of result.allocations) {
        const current = warehouseUtilization.get(allocation.warehouseId) || 0;
        warehouseUtilization.set(allocation.warehouseId, current + allocation.quantity);
      }
    }

    return {
      totalRequested,
      totalAllocated,
      totalUnallocated,
      fulfillmentRate: Math.round(fulfillmentRate * 100) / 100,
      warehouseUtilization,
    };
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const allocator = new WarehouseAllocationService([
 *   {
 *     warehouseId: 'WH-NYC',
 *     address: { city: 'New York', state: 'NY', zipCode: '10001', country: 'US' },
 *     priority: 10,
 *     shippingCostFactor: 1.0
 *   },
 *   {
 *     warehouseId: 'WH-LA',
 *     address: { city: 'Los Angeles', state: 'CA', zipCode: '90001', country: 'US' },
 *     priority: 8,
 *     shippingCostFactor: 0.9
 *   }
 * ]);
 *
 * const result = allocator.allocate(
 *   {
 *     sku: 'WIDGET-001',
 *     quantity: 100,
 *     destinationZip: '60601'  // Chicago
 *   },
 *   $json.inventory,  // Array of InventoryItem
 *   'cost-optimized'
 * );
 *
 * console.log(`Allocated from ${result.allocations.length} warehouses`);
 * console.log(`Total cost: $${result.totalEstimatedCost}`);
 *
 * return result;
 */
