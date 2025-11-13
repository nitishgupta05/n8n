/**
 * Order State Machine
 * Manages order lifecycle and state transitions
 */

import { Order, OrderStatus, OrderStateMachine, StateTransition } from './types';

/**
 * Order State Machine Service
 */
export class OrderStateMachineService {
  private stateTransitions: Map<OrderStatus, OrderStatus[]>;
  private transitionHooks: Map<string, Array<(order: Order) => void | Promise<void>>>;

  constructor() {
    this.stateTransitions = new Map();
    this.transitionHooks = new Map();
    this.initializeTransitions();
  }

  /**
   * Initialize allowed state transitions
   * @private
   */
  private initializeTransitions(): void {
    this.stateTransitions.set('pending', [
      'validated',
      'on_hold',
      'cancelled',
    ]);

    this.stateTransitions.set('validated', [
      'payment_pending',
      'payment_confirmed',
      'on_hold',
      'cancelled',
    ]);

    this.stateTransitions.set('payment_pending', [
      'payment_confirmed',
      'on_hold',
      'cancelled',
    ]);

    this.stateTransitions.set('payment_confirmed', [
      'allocated',
      'on_hold',
      'cancelled',
    ]);

    this.stateTransitions.set('allocated', [
      'picking',
      'on_hold',
      'cancelled',
    ]);

    this.stateTransitions.set('picking', [
      'packing',
      'on_hold',
      'cancelled',
    ]);

    this.stateTransitions.set('packing', [
      'shipped',
      'on_hold',
      'cancelled',
    ]);

    this.stateTransitions.set('shipped', [
      'delivered',
      'returned',
    ]);

    this.stateTransitions.set('delivered', [
      'returned',
    ]);

    this.stateTransitions.set('on_hold', [
      'validated',
      'payment_pending',
      'payment_confirmed',
      'allocated',
      'picking',
      'packing',
      'cancelled',
    ]);

    this.stateTransitions.set('cancelled', []);
    this.stateTransitions.set('returned', []);
  }

  /**
   * Check if state transition is allowed
   */
  canTransition(from: OrderStatus, to: OrderStatus): boolean {
    const allowedTransitions = this.stateTransitions.get(from);
    return allowedTransitions ? allowedTransitions.includes(to) : false;
  }

  /**
   * Get allowed transitions from current state
   */
  getAllowedTransitions(currentState: OrderStatus): OrderStatus[] {
    return this.stateTransitions.get(currentState) || [];
  }

  /**
   * Transition order to new state
   */
  async transition(
    order: Order,
    newState: OrderStatus,
    triggeredBy?: string,
    reason?: string
  ): Promise<Order> {
    // Validate transition
    if (!this.canTransition(order.status, newState)) {
      throw new Error(
        `Invalid state transition from ${order.status} to ${newState}`
      );
    }

    const oldState = order.status;

    // Execute pre-transition hooks
    await this.executeHooks(`before:${oldState}:${newState}`, order);
    await this.executeHooks(`before:any`, order);

    // Perform transition
    order.status = newState;

    // Record transition in metadata
    if (!order.metadata) {
      order.metadata = {};
    }

    if (!order.metadata.stateHistory) {
      order.metadata.stateHistory = [];
    }

    const transition: StateTransition = {
      from: oldState,
      to: newState,
      timestamp: new Date(),
      triggeredBy,
      reason,
    };

    order.metadata.stateHistory.push(transition);

    // Execute post-transition hooks
    await this.executeHooks(`after:${oldState}:${newState}`, order);
    await this.executeHooks(`after:${newState}`, order);
    await this.executeHooks(`after:any`, order);

    return order;
  }

  /**
   * Register hook for state transition
   */
  onTransition(
    event: string,
    callback: (order: Order) => void | Promise<void>
  ): void {
    if (!this.transitionHooks.has(event)) {
      this.transitionHooks.set(event, []);
    }
    this.transitionHooks.get(event)!.push(callback);
  }

  /**
   * Execute transition hooks
   * @private
   */
  private async executeHooks(event: string, order: Order): Promise<void> {
    const hooks = this.transitionHooks.get(event);
    if (!hooks) return;

    for (const hook of hooks) {
      await hook(order);
    }
  }

  /**
   * Get order state machine representation
   */
  getStateMachine(order: Order): OrderStateMachine {
    const history: StateTransition[] = order.metadata?.stateHistory || [];

    return {
      currentState: order.status,
      allowedTransitions: this.getAllowedTransitions(order.status),
      history,
    };
  }

  /**
   * Get state transition history
   */
  getTransitionHistory(order: Order): StateTransition[] {
    return order.metadata?.stateHistory || [];
  }

  /**
   * Calculate time in each state
   */
  getStateMetrics(order: Order): Map<OrderStatus, number> {
    const metrics = new Map<OrderStatus, number>();
    const history = this.getTransitionHistory(order);

    if (history.length === 0) {
      // No transitions yet, calculate time in current state
      const timeInCurrent = Date.now() - order.orderDate.getTime();
      metrics.set(order.status, timeInCurrent);
      return metrics;
    }

    // Calculate time in each state
    let previousTimestamp = order.orderDate;

    for (const transition of history) {
      const timeInState = transition.timestamp.getTime() - previousTimestamp.getTime();
      const currentTime = metrics.get(transition.from) || 0;
      metrics.set(transition.from, currentTime + timeInState);
      previousTimestamp = transition.timestamp;
    }

    // Add current state time
    const currentStateTime = Date.now() - previousTimestamp.getTime();
    const currentTime = metrics.get(order.status) || 0;
    metrics.set(order.status, currentTime + currentStateTime);

    return metrics;
  }

  /**
   * Get total processing time
   */
  getTotalProcessingTime(order: Order): number {
    const metrics = this.getStateMetrics(order);
    let total = 0;

    for (const [state, time] of metrics) {
      // Exclude terminal and hold states from processing time
      if (state !== 'cancelled' && state !== 'on_hold' && state !== 'returned') {
        total += time;
      }
    }

    return total;
  }

  /**
   * Check if order is in terminal state
   */
  isTerminalState(status: OrderStatus): boolean {
    const terminalStates: OrderStatus[] = ['cancelled', 'delivered', 'returned'];
    return terminalStates.includes(status);
  }

  /**
   * Check if order is fulfillable
   */
  isFulfillableState(status: OrderStatus): boolean {
    const fulfillableStates: OrderStatus[] = [
      'payment_confirmed',
      'allocated',
      'picking',
      'packing',
    ];
    return fulfillableStates.includes(status);
  }

  /**
   * Get next recommended state
   */
  getNextState(order: Order): OrderStatus | null {
    const allowedTransitions = this.getAllowedTransitions(order.status);

    // Define the normal flow
    const normalFlow: Record<OrderStatus, OrderStatus> = {
      pending: 'validated',
      validated: 'payment_confirmed',
      payment_pending: 'payment_confirmed',
      payment_confirmed: 'allocated',
      allocated: 'picking',
      picking: 'packing',
      packing: 'shipped',
      shipped: 'delivered',
      on_hold: 'validated',
      delivered: 'delivered',
      cancelled: 'cancelled',
      returned: 'returned',
    };

    const nextState = normalFlow[order.status];

    // Verify it's an allowed transition
    if (nextState && allowedTransitions.includes(nextState)) {
      return nextState;
    }

    // Return first allowed transition if normal flow isn't available
    return allowedTransitions.length > 0 ? allowedTransitions[0] : null;
  }

  /**
   * Auto-advance order through states
   */
  async autoAdvance(order: Order, targetState?: OrderStatus): Promise<Order> {
    const target = targetState || 'shipped';

    while (order.status !== target && !this.isTerminalState(order.status)) {
      const nextState = this.getNextState(order);

      if (!nextState) {
        throw new Error(`Cannot auto-advance from ${order.status}`);
      }

      await this.transition(order, nextState, 'auto-advance', 'Automated progression');

      // Prevent infinite loops
      if (nextState === order.status) {
        break;
      }
    }

    return order;
  }

  /**
   * Rollback to previous state
   */
  async rollback(order: Order, reason?: string): Promise<Order> {
    const history = this.getTransitionHistory(order);

    if (history.length === 0) {
      throw new Error('Cannot rollback: no transition history');
    }

    const previousTransition = history[history.length - 1];
    const previousState = previousTransition.from;

    // Check if we can transition back
    if (!this.canTransition(order.status, previousState)) {
      throw new Error(
        `Cannot rollback from ${order.status} to ${previousState}: transition not allowed`
      );
    }

    return await this.transition(
      order,
      previousState,
      'rollback',
      reason || 'State rollback'
    );
  }

  /**
   * Get state flow visualization
   */
  getStateFlow(): Record<OrderStatus, OrderStatus[]> {
    const flow: Record<string, OrderStatus[]> = {};

    for (const [state, transitions] of this.stateTransitions) {
      flow[state] = transitions;
    }

    return flow as Record<OrderStatus, OrderStatus[]>;
  }

  /**
   * Validate state machine configuration
   */
  validateConfiguration(): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    // Check that all states have transitions defined
    const allStates: OrderStatus[] = [
      'pending',
      'validated',
      'payment_pending',
      'payment_confirmed',
      'allocated',
      'picking',
      'packing',
      'shipped',
      'delivered',
      'cancelled',
      'on_hold',
      'returned',
    ];

    for (const state of allStates) {
      if (!this.stateTransitions.has(state)) {
        errors.push(`State ${state} has no transitions defined`);
      }
    }

    // Check for orphaned states (states that can't be reached)
    const reachableStates = new Set<OrderStatus>(['pending']);

    for (const [state, transitions] of this.stateTransitions) {
      for (const target of transitions) {
        reachableStates.add(target);
      }
    }

    for (const state of allStates) {
      if (!reachableStates.has(state)) {
        errors.push(`State ${state} is not reachable`);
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
 * const stateMachine = new OrderStateMachineService();
 *
 * // Register transition hooks
 * stateMachine.onTransition('after:shipped', async (order) => {
 *   console.log(`Order ${order.orderId} has been shipped`);
 *   // Send notification, update external systems, etc.
 * });
 *
 * stateMachine.onTransition('before:cancelled', async (order) => {
 *   console.log(`Order ${order.orderId} is being cancelled`);
 *   // Release inventory, refund payment, etc.
 * });
 *
 * // Check allowed transitions
 * const allowed = stateMachine.getAllowedTransitions($json.order.status);
 * console.log('Allowed transitions:', allowed);
 *
 * // Transition to new state
 * const updatedOrder = await stateMachine.transition(
 *   $json.order,
 *   'picking',
 *   'warehouse-system',
 *   'Order picked by warehouse'
 * );
 *
 * // Get state metrics
 * const metrics = stateMachine.getStateMetrics(updatedOrder);
 * for (const [state, timeMs] of metrics) {
 *   const hours = timeMs / (1000 * 60 * 60);
 *   console.log(`Time in ${state}: ${hours.toFixed(2)} hours`);
 * }
 *
 * // Auto-advance order
 * await stateMachine.autoAdvance($json.order, 'shipped');
 *
 * return { order: updatedOrder, metrics };
 */
