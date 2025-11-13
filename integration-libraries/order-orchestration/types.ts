/**
 * Common types for order orchestration
 */

export interface Order {
  orderId: string;
  customerId: string;
  orderDate: Date;
  status: OrderStatus;
  lineItems: OrderLineItem[];
  shippingAddress: Address;
  billingAddress?: Address;
  paymentMethod?: string;
  totalAmount: number;
  currency: string;
  priority?: OrderPriority;
  channel?: string;
  metadata?: Record<string, any>;
}

export interface OrderLineItem {
  lineId: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  warehouseId?: string;
  status?: LineItemStatus;
}

export interface Address {
  street1: string;
  street2?: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  phone?: string;
  email?: string;
}

export type OrderStatus =
  | 'pending'
  | 'validated'
  | 'payment_pending'
  | 'payment_confirmed'
  | 'allocated'
  | 'picking'
  | 'packing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'on_hold'
  | 'returned';

export type LineItemStatus =
  | 'pending'
  | 'allocated'
  | 'backordered'
  | 'picked'
  | 'packed'
  | 'shipped'
  | 'cancelled';

export type OrderPriority = 'low' | 'normal' | 'high' | 'urgent';

export interface ValidationRule {
  name: string;
  description: string;
  validate: (order: Order) => ValidationResult;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationWarning[];
}

export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

export interface ValidationWarning {
  field: string;
  message: string;
  code: string;
}

export interface RoutingDecision {
  warehouseId: string;
  reason: string;
  score: number;
  estimatedCost?: number;
  estimatedDays?: number;
}

export interface OrderStateMachine {
  currentState: OrderStatus;
  allowedTransitions: OrderStatus[];
  history: StateTransition[];
}

export interface StateTransition {
  from: OrderStatus;
  to: OrderStatus;
  timestamp: Date;
  triggeredBy?: string;
  reason?: string;
}

export interface BusinessRule {
  id: string;
  name: string;
  description: string;
  priority: number;
  condition: (order: Order, context?: any) => boolean;
  action: (order: Order, context?: any) => Order | void;
  enabled: boolean;
}

export interface RuleExecutionResult {
  ruleId: string;
  ruleName: string;
  executed: boolean;
  conditionMet: boolean;
  success: boolean;
  error?: string;
  modifications?: string[];
}
