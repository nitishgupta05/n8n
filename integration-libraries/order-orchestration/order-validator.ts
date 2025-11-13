/**
 * Order Validation Service
 * Validates orders against business rules and data integrity
 */

import { Order, ValidationRule, ValidationResult, ValidationError, ValidationWarning } from './types';

/**
 * Order Validator Service
 */
export class OrderValidator {
  private rules: ValidationRule[] = [];

  constructor() {
    this.initializeDefaultRules();
  }

  /**
   * Initialize default validation rules
   * @private
   */
  private initializeDefaultRules(): void {
    this.addRule({
      name: 'required_fields',
      description: 'Validate required order fields',
      validate: (order) => this.validateRequiredFields(order),
    });

    this.addRule({
      name: 'address_format',
      description: 'Validate address formatting',
      validate: (order) => this.validateAddressFormat(order),
    });

    this.addRule({
      name: 'line_items',
      description: 'Validate line items',
      validate: (order) => this.validateLineItems(order),
    });

    this.addRule({
      name: 'totals',
      description: 'Validate order totals',
      validate: (order) => this.validateTotals(order),
    });

    this.addRule({
      name: 'customer_data',
      description: 'Validate customer data',
      validate: (order) => this.validateCustomerData(order),
    });
  }

  /**
   * Add custom validation rule
   */
  addRule(rule: ValidationRule): void {
    this.rules.push(rule);
  }

  /**
   * Remove validation rule by name
   */
  removeRule(ruleName: string): void {
    this.rules = this.rules.filter(r => r.name !== ruleName);
  }

  /**
   * Validate order against all rules
   */
  validate(order: Order): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    for (const rule of this.rules) {
      try {
        const result = rule.validate(order);
        errors.push(...result.errors);
        warnings.push(...result.warnings);
      } catch (error) {
        errors.push({
          field: 'validation',
          message: `Rule '${rule.name}' failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
          code: 'RULE_EXECUTION_ERROR',
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Validate required fields
   * @private
   */
  private validateRequiredFields(order: Order): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    if (!order.orderId) {
      errors.push({
        field: 'orderId',
        message: 'Order ID is required',
        code: 'MISSING_ORDER_ID',
      });
    }

    if (!order.customerId) {
      errors.push({
        field: 'customerId',
        message: 'Customer ID is required',
        code: 'MISSING_CUSTOMER_ID',
      });
    }

    if (!order.orderDate) {
      errors.push({
        field: 'orderDate',
        message: 'Order date is required',
        code: 'MISSING_ORDER_DATE',
      });
    }

    if (!order.shippingAddress) {
      errors.push({
        field: 'shippingAddress',
        message: 'Shipping address is required',
        code: 'MISSING_SHIPPING_ADDRESS',
      });
    }

    if (!order.lineItems || order.lineItems.length === 0) {
      errors.push({
        field: 'lineItems',
        message: 'Order must have at least one line item',
        code: 'NO_LINE_ITEMS',
      });
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  /**
   * Validate address format
   * @private
   */
  private validateAddressFormat(order: Order): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    const validateAddress = (address: any, fieldPrefix: string) => {
      if (!address) return;

      if (!address.street1) {
        errors.push({
          field: `${fieldPrefix}.street1`,
          message: 'Street address is required',
          code: 'MISSING_STREET',
        });
      }

      if (!address.city) {
        errors.push({
          field: `${fieldPrefix}.city`,
          message: 'City is required',
          code: 'MISSING_CITY',
        });
      }

      if (!address.state) {
        errors.push({
          field: `${fieldPrefix}.state`,
          message: 'State is required',
          code: 'MISSING_STATE',
        });
      }

      if (!address.zipCode) {
        errors.push({
          field: `${fieldPrefix}.zipCode`,
          message: 'ZIP code is required',
          code: 'MISSING_ZIP',
        });
      } else {
        // Validate ZIP format for US addresses
        if (address.country === 'US' && !/^\d{5}(-\d{4})?$/.test(address.zipCode)) {
          warnings.push({
            field: `${fieldPrefix}.zipCode`,
            message: 'ZIP code format may be invalid',
            code: 'INVALID_ZIP_FORMAT',
          });
        }
      }

      if (!address.country) {
        errors.push({
          field: `${fieldPrefix}.country`,
          message: 'Country is required',
          code: 'MISSING_COUNTRY',
        });
      }

      // Validate phone if present
      if (address.phone && !/^\+?[\d\s\-\(\)]+$/.test(address.phone)) {
        warnings.push({
          field: `${fieldPrefix}.phone`,
          message: 'Phone number format may be invalid',
          code: 'INVALID_PHONE_FORMAT',
        });
      }

      // Validate email if present
      if (address.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address.email)) {
        errors.push({
          field: `${fieldPrefix}.email`,
          message: 'Email address is invalid',
          code: 'INVALID_EMAIL',
        });
      }
    };

    validateAddress(order.shippingAddress, 'shippingAddress');
    if (order.billingAddress) {
      validateAddress(order.billingAddress, 'billingAddress');
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  /**
   * Validate line items
   * @private
   */
  private validateLineItems(order: Order): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    if (!order.lineItems || order.lineItems.length === 0) {
      return { valid: true, errors, warnings };
    }

    order.lineItems.forEach((item, index) => {
      if (!item.lineId) {
        errors.push({
          field: `lineItems[${index}].lineId`,
          message: 'Line item ID is required',
          code: 'MISSING_LINE_ID',
        });
      }

      if (!item.sku) {
        errors.push({
          field: `lineItems[${index}].sku`,
          message: 'SKU is required',
          code: 'MISSING_SKU',
        });
      }

      if (!item.quantity || item.quantity <= 0) {
        errors.push({
          field: `lineItems[${index}].quantity`,
          message: 'Quantity must be greater than 0',
          code: 'INVALID_QUANTITY',
        });
      }

      if (item.quantity > 1000) {
        warnings.push({
          field: `lineItems[${index}].quantity`,
          message: 'Large quantity order may require special handling',
          code: 'LARGE_QUANTITY',
        });
      }

      if (item.unitPrice === undefined || item.unitPrice < 0) {
        errors.push({
          field: `lineItems[${index}].unitPrice`,
          message: 'Unit price must be >= 0',
          code: 'INVALID_UNIT_PRICE',
        });
      }

      if (item.totalPrice === undefined || item.totalPrice < 0) {
        errors.push({
          field: `lineItems[${index}].totalPrice`,
          message: 'Total price must be >= 0',
          code: 'INVALID_TOTAL_PRICE',
        });
      }

      // Validate calculated total
      const calculatedTotal = item.quantity * item.unitPrice;
      if (Math.abs(calculatedTotal - item.totalPrice) > 0.01) {
        errors.push({
          field: `lineItems[${index}].totalPrice`,
          message: `Total price mismatch: expected ${calculatedTotal}, got ${item.totalPrice}`,
          code: 'PRICE_MISMATCH',
        });
      }
    });

    // Check for duplicate line IDs
    const lineIds = order.lineItems.map(item => item.lineId);
    const duplicates = lineIds.filter((id, index) => lineIds.indexOf(id) !== index);
    if (duplicates.length > 0) {
      errors.push({
        field: 'lineItems',
        message: `Duplicate line IDs found: ${duplicates.join(', ')}`,
        code: 'DUPLICATE_LINE_IDS',
      });
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  /**
   * Validate order totals
   * @private
   */
  private validateTotals(order: Order): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    if (order.totalAmount === undefined || order.totalAmount < 0) {
      errors.push({
        field: 'totalAmount',
        message: 'Total amount must be >= 0',
        code: 'INVALID_TOTAL',
      });
    }

    if (!order.currency) {
      errors.push({
        field: 'currency',
        message: 'Currency is required',
        code: 'MISSING_CURRENCY',
      });
    }

    // Validate total matches sum of line items
    if (order.lineItems && order.lineItems.length > 0) {
      const lineItemsTotal = order.lineItems.reduce(
        (sum, item) => sum + item.totalPrice,
        0
      );

      // Allow for small rounding differences
      if (Math.abs(lineItemsTotal - order.totalAmount) > 0.02) {
        warnings.push({
          field: 'totalAmount',
          message: `Order total (${order.totalAmount}) doesn't match sum of line items (${lineItemsTotal})`,
          code: 'TOTAL_MISMATCH',
        });
      }
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  /**
   * Validate customer data
   * @private
   */
  private validateCustomerData(order: Order): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    if (order.customerId && order.customerId.length < 3) {
      errors.push({
        field: 'customerId',
        message: 'Customer ID is too short',
        code: 'INVALID_CUSTOMER_ID',
      });
    }

    // Check for test/placeholder data
    const testPatterns = ['test', 'example', 'sample', 'demo'];
    const customerIdLower = order.customerId?.toLowerCase() || '';

    if (testPatterns.some(pattern => customerIdLower.includes(pattern))) {
      warnings.push({
        field: 'customerId',
        message: 'Customer ID appears to be test data',
        code: 'TEST_DATA_DETECTED',
      });
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  /**
   * Validate specific order fields
   */
  validateFields(order: Order, fields: string[]): ValidationResult {
    // Create temporary validator with only relevant rules
    const tempValidator = new OrderValidator();
    tempValidator.rules = this.rules.filter(rule =>
      fields.some(field => rule.name.includes(field.toLowerCase()))
    );

    return tempValidator.validate(order);
  }

  /**
   * Quick validation check (returns boolean)
   */
  isValid(order: Order): boolean {
    return this.validate(order).valid;
  }

  /**
   * Get validation summary
   */
  getValidationSummary(result: ValidationResult): string {
    const parts: string[] = [];

    if (result.valid) {
      parts.push('Order validation passed');
    } else {
      parts.push(`Order validation failed with ${result.errors.length} error(s)`);
    }

    if (result.warnings.length > 0) {
      parts.push(`${result.warnings.length} warning(s) found`);
    }

    return parts.join(', ');
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const validator = new OrderValidator();
 *
 * // Add custom rule
 * validator.addRule({
 *   name: 'fraud_check',
 *   description: 'Check for fraud indicators',
 *   validate: (order) => {
 *     const errors = [];
 *     const warnings = [];
 *
 *     if (order.totalAmount > 10000) {
 *       warnings.push({
 *         field: 'totalAmount',
 *         message: 'High value order requires manual review',
 *         code: 'HIGH_VALUE_ORDER'
 *       });
 *     }
 *
 *     return { valid: errors.length === 0, errors, warnings };
 *   }
 * });
 *
 * // Validate order
 * const result = validator.validate($json.order);
 *
 * if (!result.valid) {
 *   console.error('Validation errors:', result.errors);
 *   throw new Error('Order validation failed');
 * }
 *
 * if (result.warnings.length > 0) {
 *   console.warn('Validation warnings:', result.warnings);
 * }
 *
 * return { validation: result, order: $json.order };
 */
