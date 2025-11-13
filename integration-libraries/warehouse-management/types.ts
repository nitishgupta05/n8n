/**
 * Common types for warehouse management
 */

export interface WarehouseLocation {
  locationId: string;
  warehouseId: string;
  zone: string;
  aisle: string;
  rack: string;
  shelf: string;
  bin: string;
  locationType?: 'pick' | 'reserve' | 'receiving' | 'packing' | 'staging';
  coordinates?: {
    x: number;
    y: number;
    z: number;
  };
}

export interface PickTask {
  taskId: string;
  orderId: string;
  lineId: string;
  sku: string;
  quantity: number;
  location: WarehouseLocation;
  priority: number;
  status: 'pending' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
  assignedTo?: string;
  sequence?: number;
}

export interface PickList {
  pickListId: string;
  orderId: string;
  warehouseId: string;
  tasks: PickTask[];
  totalItems: number;
  pickPath?: string[];
  estimatedTime?: number; // minutes
  priority: 'low' | 'normal' | 'high' | 'urgent';
  status: 'pending' | 'in_progress' | 'completed';
  assignedTo?: string;
  createdAt: Date;
}

export interface Wave {
  waveId: string;
  warehouseId: string;
  orders: string[];
  pickLists: PickList[];
  totalOrders: number;
  totalItems: number;
  status: 'planning' | 'released' | 'picking' | 'completed';
  releaseTime?: Date;
  cutoffTime?: Date;
  carrier?: string;
  shippingMethod?: string;
}

export interface PackingStation {
  stationId: string;
  warehouseId: string;
  operatorId?: string;
  status: 'available' | 'busy' | 'offline';
  capabilities: string[];
}

export interface PackingTask {
  taskId: string;
  orderId: string;
  items: PickTask[];
  packingStation?: PackingStation;
  boxSuggestion?: BoxRecommendation;
  status: 'pending' | 'in_progress' | 'completed';
}

export interface BoxRecommendation {
  boxType: string;
  dimensions: {
    length: number;
    width: number;
    height: number;
  };
  weight: number;
  utilization: number; // percentage
  items: Array<{
    sku: string;
    quantity: number;
    placement?: string;
  }>;
}

export interface InventoryItem {
  sku: string;
  description?: string;
  dimensions: {
    length: number;
    width: number;
    height: number;
  };
  weight: number;
  quantity: number;
  location?: WarehouseLocation;
}

export interface PutawayTask {
  taskId: string;
  sku: string;
  quantity: number;
  currentLocation: WarehouseLocation;
  suggestedLocation: WarehouseLocation;
  reason: string;
  priority: number;
  status: 'pending' | 'assigned' | 'completed';
}

export type PickingStrategy =
  | 'discrete'
  | 'batch'
  | 'zone'
  | 'wave'
  | 'cluster';
