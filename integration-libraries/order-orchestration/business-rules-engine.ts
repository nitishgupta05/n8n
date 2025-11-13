/**
 * Business Rules Engine
 * Executes configurable business rules on orders
 */

import { Order, BusinessRule, RuleExecutionResult, OrderPriority } from './types';

/**
 * Business Rules Engine Service
 */
export class BusinessRulesEngine {
  private rules: Map<string, BusinessRule>;
  private ruleExecutionLog: RuleExecutionResult[];

  constructor() {
    this.rules = new Map();
    this.ruleExecutionLog = [];
    this.initializeDefaultRules();
  }

  /**
   * Initialize default business rules
   * @private
   */
  private initializeDefaultRules(): void {
    // High value order rule
    this.addRule({
      id: 'high-value-order',
      name: 'High Value Order Priority',
      description: 'Increase priority for orders over $1000',
      priority: 100,
      condition: (order) => order.totalAmount > 1000,
      action: (order) => {
        order.priority = 'high';
        if (!order.metadata) order.metadata = {};
        order.metadata.highValueFlag = true;
      },
      enabled: true,
    });

    // Bulk order rule
    this.addRule({
      id: 'bulk-order',
      name: 'Bulk Order Detection',
      description: 'Flag orders with more than 50 items',
      priority: 90,
      condition: (order) => {
        const totalItems = order.lineItems.reduce((sum, item) => sum + item.quantity, 0);
        return totalItems > 50;
      },
      action: (order) => {
        if (!order.metadata) order.metadata = {};
        order.metadata.bulkOrder = true;
        order.metadata.requiresSpecialHandling = true;
      },
      enabled: true,
    });

    // International shipping rule
    this.addRule({
      id: 'international-shipping',
      name: 'International Shipping Requirements',
      description: 'Add requirements for international orders',
      priority: 80,
      condition: (order) => order.shippingAddress.country !== 'US',
      action: (order) => {
        if (!order.metadata) order.metadata = {};
        order.metadata.requiresCustomsDocuments = true;
        order.metadata.internationalShipping = true;
      },
      enabled: true,
    });

    // Same address rule
    this.addRule({
      id: 'same-billing-shipping',
      name: 'Same Billing and Shipping Address',
      description: 'Use shipping address as billing if not provided',
      priority: 70,
      condition: (order) => !order.billingAddress,
      action: (order) => {
        order.billingAddress = { ...order.shippingAddress };
      },
      enabled: true,
    });

    // Weekend order rule
    this.addRule({
      id: 'weekend-order',
      name: 'Weekend Order Processing',
      description: 'Flag orders placed on weekends',
      priority: 60,
      condition: (order) => {
        const day = order.orderDate.getDay();
        return day === 0 || day === 6; // Sunday or Saturday
      },
      action: (order) => {
        if (!order.metadata) order.metadata = {};
        order.metadata.weekendOrder = true;
        order.metadata.expectedProcessingDelay = '1-2 business days';
      },
      enabled: true,
    });

    // Rush order rule
    this.addRule({
      id: 'rush-order',
      name: 'Rush Order Detection',
      description: 'Detect and prioritize rush orders',
      priority: 150,
      condition: (order) => {
        return order.metadata?.rushOrder === true || order.priority === 'urgent';
      },
      action: (order) => {
        order.priority = 'urgent';
        if (!order.metadata) order.metadata = {};
        order.metadata.requiresExpediting = true;
      },
      enabled: true,
    });
  }

  /**
   * Add business rule
   */
  addRule(rule: BusinessRule): void {
    this.rules.set(rule.id, rule);
  }

  /**
   * Remove business rule
   */
  removeRule(ruleId: string): void {
    this.rules.delete(ruleId);
  }

  /**
   * Get rule by ID
   */
  getRule(ruleId: string): BusinessRule | undefined {
    return this.rules.get(ruleId);
  }

  /**
   * Get all rules
   */
  getAllRules(): BusinessRule[] {
    return Array.from(this.rules.values());
  }

  /**
   * Enable rule
   */
  enableRule(ruleId: string): void {
    const rule = this.rules.get(ruleId);
    if (rule) {
      rule.enabled = true;
    }
  }

  /**
   * Disable rule
   */
  disableRule(ruleId: string): void {
    const rule = this.rules.get(ruleId);
    if (rule) {
      rule.enabled = false;
    }
  }

  /**
   * Execute all applicable rules on an order
   */
  async executeRules(order: Order, context?: any): Promise<RuleExecutionResult[]> {
    const results: RuleExecutionResult[] = [];

    // Sort rules by priority (highest first)
    const sortedRules = Array.from(this.rules.values())
      .filter(rule => rule.enabled)
      .sort((a, b) => b.priority - a.priority);

    for (const rule of sortedRules) {
      const result = await this.executeRule(rule, order, context);
      results.push(result);
      this.ruleExecutionLog.push(result);
    }

    return results;
  }

  /**
   * Execute a single rule
   * @private
   */
  private async executeRule(
    rule: BusinessRule,
    order: Order,
    context?: any
  ): Promise<RuleExecutionResult> {
    const result: RuleExecutionResult = {
      ruleId: rule.id,
      ruleName: rule.name,
      executed: false,
      conditionMet: false,
      success: false,
    };

    try {
      // Evaluate condition
      result.conditionMet = rule.condition(order, context);

      if (result.conditionMet) {
        // Track original state for modification detection
        const originalOrder = JSON.stringify(order);

        // Execute action
        const actionResult = rule.action(order, context);

        // Handle async actions
        if (actionResult instanceof Promise) {
          await actionResult;
        }

        result.executed = true;
        result.success = true;

        // Detect modifications
        const modifiedOrder = JSON.stringify(order);
        if (originalOrder !== modifiedOrder) {
          result.modifications = this.detectModifications(
            JSON.parse(originalOrder),
            order
          );
        }
      }
    } catch (error) {
      result.executed = true;
      result.success = false;
      result.error = error instanceof Error ? error.message : 'Unknown error';
    }

    return result;
  }

  /**
   * Detect modifications made to order
   * @private
   */
  private detectModifications(original: Order, modified: Order): string[] {
    const modifications: string[] = [];

    // Compare top-level fields
    const fields: (keyof Order)[] = [
      'status',
      'priority',
      'totalAmount',
      'currency',
      'paymentMethod',
    ];

    for (const field of fields) {
      if (original[field] !== modified[field]) {
        modifications.push(
          `${field}: ${original[field]} → ${modified[field]}`
        );
      }
    }

    // Check metadata changes
    if (JSON.stringify(original.metadata) !== JSON.stringify(modified.metadata)) {
      modifications.push('metadata updated');
    }

    return modifications;
  }

  /**
   * Execute specific rule by ID
   */
  async executeRuleById(
    ruleId: string,
    order: Order,
    context?: any
  ): Promise<RuleExecutionResult> {
    const rule = this.rules.get(ruleId);

    if (!rule) {
      return {
        ruleId,
        ruleName: 'Unknown',
        executed: false,
        conditionMet: false,
        success: false,
        error: `Rule ${ruleId} not found`,
      };
    }

    if (!rule.enabled) {
      return {
        ruleId,
        ruleName: rule.name,
        executed: false,
        conditionMet: false,
        success: false,
        error: 'Rule is disabled',
      };
    }

    return await this.executeRule(rule, order, context);
  }

  /**
   * Test rule condition without executing action
   */
  testRule(ruleId: string, order: Order, context?: any): boolean {
    const rule = this.rules.get(ruleId);
    if (!rule) return false;

    try {
      return rule.condition(order, context);
    } catch (error) {
      return false;
    }
  }

  /**
   * Get rules that would apply to an order
   */
  getApplicableRules(order: Order, context?: any): BusinessRule[] {
    const applicable: BusinessRule[] = [];

    for (const rule of this.rules.values()) {
      if (!rule.enabled) continue;

      try {
        if (rule.condition(order, context)) {
          applicable.push(rule);
        }
      } catch (error) {
        // Skip rules that error during condition evaluation
      }
    }

    return applicable.sort((a, b) => b.priority - a.priority);
  }

  /**
   * Get execution log
   */
  getExecutionLog(limit?: number): RuleExecutionResult[] {
    const log = [...this.ruleExecutionLog].reverse();
    return limit ? log.slice(0, limit) : log;
  }

  /**
   * Clear execution log
   */
  clearExecutionLog(): void {
    this.ruleExecutionLog = [];
  }

  /**
   * Get execution statistics
   */
  getExecutionStats(): {
    totalExecutions: number;
    successfulExecutions: number;
    failedExecutions: number;
    rulesExecuted: Map<string, number>;
    averageExecutionTime?: number;
  } {
    const rulesExecuted = new Map<string, number>();

    let successful = 0;
    let failed = 0;

    for (const result of this.ruleExecutionLog) {
      if (result.executed) {
        const count = rulesExecuted.get(result.ruleId) || 0;
        rulesExecuted.set(result.ruleId, count + 1);

        if (result.success) {
          successful++;
        } else {
          failed++;
        }
      }
    }

    return {
      totalExecutions: this.ruleExecutionLog.length,
      successfulExecutions: successful,
      failedExecutions: failed,
      rulesExecuted,
    };
  }

  /**
   * Create rule from template
   */
  createRuleFromTemplate(
    id: string,
    name: string,
    template: 'discount' | 'priority' | 'routing' | 'flag',
    params: Record<string, any>
  ): BusinessRule {
    let rule: BusinessRule;

    switch (template) {
      case 'discount':
        rule = {
          id,
          name,
          description: `Apply ${params.discountPercent}% discount for orders over $${params.minAmount}`,
          priority: params.priority || 50,
          condition: (order) => order.totalAmount >= params.minAmount,
          action: (order) => {
            const discount = order.totalAmount * (params.discountPercent / 100);
            order.totalAmount -= discount;
            if (!order.metadata) order.metadata = {};
            order.metadata.discountApplied = discount;
          },
          enabled: true,
        };
        break;

      case 'priority':
        rule = {
          id,
          name,
          description: `Set priority to ${params.priority} based on condition`,
          priority: params.rulePriority || 50,
          condition: (order) => params.condition(order),
          action: (order) => {
            order.priority = params.priority;
          },
          enabled: true,
        };
        break;

      case 'routing':
        rule = {
          id,
          name,
          description: `Route to warehouse ${params.warehouseId}`,
          priority: params.priority || 50,
          condition: (order) => params.condition(order),
          action: (order) => {
            for (const lineItem of order.lineItems) {
              lineItem.warehouseId = params.warehouseId;
            }
          },
          enabled: true,
        };
        break;

      case 'flag':
        rule = {
          id,
          name,
          description: `Flag orders matching condition`,
          priority: params.priority || 50,
          condition: (order) => params.condition(order),
          action: (order) => {
            if (!order.metadata) order.metadata = {};
            order.metadata[params.flagName] = params.flagValue || true;
          },
          enabled: true,
        };
        break;

      default:
        throw new Error(`Unknown template: ${template}`);
    }

    this.addRule(rule);
    return rule;
  }

  /**
   * Import rules from configuration
   */
  importRules(rulesConfig: Partial<BusinessRule>[]): void {
    for (const config of rulesConfig) {
      if (!config.id || !config.name || !config.condition || !config.action) {
        console.warn('Skipping invalid rule configuration:', config);
        continue;
      }

      const rule: BusinessRule = {
        id: config.id,
        name: config.name,
        description: config.description || '',
        priority: config.priority || 50,
        condition: config.condition,
        action: config.action,
        enabled: config.enabled !== false,
      };

      this.addRule(rule);
    }
  }

  /**
   * Export rules configuration
   */
  exportRules(): BusinessRule[] {
    return Array.from(this.rules.values());
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const rulesEngine = new BusinessRulesEngine();
 *
 * // Add custom rule
 * rulesEngine.addRule({
 *   id: 'vip-customer',
 *   name: 'VIP Customer Priority',
 *   description: 'Prioritize orders from VIP customers',
 *   priority: 200,
 *   condition: (order, context) => {
 *     return context?.customerTier === 'VIP';
 *   },
 *   action: (order) => {
 *     order.priority = 'urgent';
 *     if (!order.metadata) order.metadata = {};
 *     order.metadata.vipCustomer = true;
 *     order.metadata.expeditedShipping = true;
 *   },
 *   enabled: true
 * });
 *
 * // Create rule from template
 * rulesEngine.createRuleFromTemplate(
 *   'free-shipping',
 *   'Free Shipping Over $100',
 *   'flag',
 *   {
 *     priority: 75,
 *     condition: (order) => order.totalAmount >= 100,
 *     flagName: 'freeShipping',
 *     flagValue: true
 *   }
 * );
 *
 * // Execute rules
 * const results = await rulesEngine.executeRules(
 *   $json.order,
 *   { customerTier: 'VIP', source: 'web' }
 * );
 *
 * // Log results
 * for (const result of results) {
 *   if (result.executed && result.success) {
 *     console.log(`✓ ${result.ruleName}: ${result.modifications?.join(', ')}`);
 *   } else if (result.error) {
 *     console.error(`✗ ${result.ruleName}: ${result.error}`);
 *   }
 * }
 *
 * // Get applicable rules
 * const applicable = rulesEngine.getApplicableRules($json.order);
 * console.log(`${applicable.length} rules would apply`);
 *
 * // Get stats
 * const stats = rulesEngine.getExecutionStats();
 * console.log(`Success rate: ${(stats.successfulExecutions / stats.totalExecutions * 100).toFixed(1)}%`);
 *
 * return { order: $json.order, results, stats };
 */
