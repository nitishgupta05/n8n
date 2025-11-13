/**
 * Common types for inventory management
 */

export interface InventoryItem {
  sku: string;
  warehouseId: string;
  quantityOnHand: number;
  quantityReserved: number;
  quantityIncoming?: number;
  leadTimeDays?: number;
  unitCost?: number;
  safetyStock?: number;
  reorderPoint?: number;
  reorderQuantity?: number;
}

export interface DemandForecast {
  sku: string;
  averageDailyDemand: number;
  demandVariability?: number;
  seasonalityFactor?: number;
}

export interface SupplyChainMetrics {
  leadTimeDays: number;
  leadTimeVariability?: number;
  orderCost?: number;
  holdingCostPerUnit?: number;
  serviceLevel?: number; // e.g., 0.95 for 95%
}

export interface ATPResult {
  sku: string;
  availableToPromise: number;
  breakdown: {
    onHand: number;
    reserved: number;
    incoming: number;
    netAvailable: number;
  };
  canFulfill: boolean;
  shortfall?: number;
}

export interface SafetyStockResult {
  sku: string;
  safetyStock: number;
  calculation: {
    method: 'fixed' | 'statistical' | 'time-based';
    inputs: Record<string, any>;
    zScore?: number;
  };
}

export interface ReorderPointResult {
  sku: string;
  reorderPoint: number;
  reorderQuantity: number;
  eoq?: number;
  calculation: {
    method: 'eoq' | 'fixed' | 'min-max';
    inputs: Record<string, any>;
  };
}

export interface WarehouseAllocation {
  warehouseId: string;
  quantity: number;
  priority: number;
  distance?: number;
  estimatedShippingCost?: number;
}

export interface AllocationStrategy = 'nearest' | 'cost-optimized' | 'balanced' | 'priority';
