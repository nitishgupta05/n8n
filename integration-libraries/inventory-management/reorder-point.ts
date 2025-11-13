/**
 * Reorder Point Calculator
 * Calculates optimal reorder points and quantities using EOQ and other methods
 */

import { DemandForecast, SupplyChainMetrics, ReorderPointResult } from './types';

/**
 * Reorder Point Calculator Service
 */
export class ReorderPointCalculator {
  /**
   * Calculate Economic Order Quantity (EOQ)
   * Formula: EOQ = √(2 × D × S / H)
   * Where:
   * - D = Annual demand
   * - S = Ordering cost per order
   * - H = Holding cost per unit per year
   *
   * @param annualDemand - Total annual demand
   * @param orderCost - Cost per order
   * @param holdingCostPerUnit - Annual holding cost per unit
   * @returns Economic order quantity
   */
  calculateEOQ(
    annualDemand: number,
    orderCost: number,
    holdingCostPerUnit: number
  ): number {
    if (holdingCostPerUnit === 0) {
      throw new Error('Holding cost cannot be zero');
    }

    const eoq = Math.sqrt((2 * annualDemand * orderCost) / holdingCostPerUnit);
    return Math.ceil(eoq);
  }

  /**
   * Calculate Reorder Point using basic formula
   * Formula: ROP = (Average Daily Demand × Lead Time) + Safety Stock
   *
   * @param demand - Demand forecast
   * @param metrics - Supply chain metrics
   * @param safetyStock - Safety stock level
   * @returns Reorder point result
   */
  calculateBasicReorderPoint(
    demand: DemandForecast,
    metrics: SupplyChainMetrics,
    safetyStock: number
  ): ReorderPointResult {
    const leadTimeDemand = demand.averageDailyDemand * metrics.leadTimeDays;
    const reorderPoint = Math.ceil(leadTimeDemand + safetyStock);

    // Calculate EOQ if costs are provided
    let eoq: number | undefined;
    if (metrics.orderCost && metrics.holdingCostPerUnit) {
      const annualDemand = demand.averageDailyDemand * 365;
      eoq = this.calculateEOQ(
        annualDemand,
        metrics.orderCost,
        metrics.holdingCostPerUnit
      );
    }

    return {
      sku: demand.sku,
      reorderPoint,
      reorderQuantity: eoq || Math.ceil(leadTimeDemand * 2), // Default to 2x lead time demand
      eoq,
      calculation: {
        method: 'eoq',
        inputs: {
          averageDailyDemand: demand.averageDailyDemand,
          leadTimeDays: metrics.leadTimeDays,
          safetyStock,
          leadTimeDemand,
        },
      },
    };
  }

  /**
   * Calculate Min-Max inventory levels
   * Min = Reorder Point
   * Max = Reorder Point + Reorder Quantity
   *
   * @param demand - Demand forecast
   * @param metrics - Supply chain metrics
   * @param safetyStock - Safety stock level
   * @param reviewPeriod - Days between inventory reviews
   * @returns Min-Max reorder point result
   */
  calculateMinMaxReorderPoint(
    demand: DemandForecast,
    metrics: SupplyChainMetrics,
    safetyStock: number,
    reviewPeriod: number = 7
  ): ReorderPointResult & { minLevel: number; maxLevel: number } {
    // Min level (reorder point)
    const leadTimeDemand = demand.averageDailyDemand * metrics.leadTimeDays;
    const minLevel = Math.ceil(leadTimeDemand + safetyStock);

    // Max level calculation
    const reviewPeriodDemand = demand.averageDailyDemand * reviewPeriod;
    const reorderQuantity = Math.ceil(reviewPeriodDemand + leadTimeDemand);
    const maxLevel = minLevel + reorderQuantity;

    return {
      sku: demand.sku,
      reorderPoint: minLevel,
      reorderQuantity,
      minLevel,
      maxLevel,
      calculation: {
        method: 'min-max',
        inputs: {
          averageDailyDemand: demand.averageDailyDemand,
          leadTimeDays: metrics.leadTimeDays,
          safetyStock,
          reviewPeriod,
          leadTimeDemand,
          reviewPeriodDemand,
        },
      },
    };
  }

  /**
   * Calculate reorder point with variable lead time
   * Accounts for lead time uncertainty
   *
   * @param demand - Demand forecast
   * @param metrics - Supply chain metrics with variability
   * @param safetyStock - Safety stock level
   * @returns Reorder point result
   */
  calculateVariableLeadTimeReorderPoint(
    demand: DemandForecast,
    metrics: SupplyChainMetrics,
    safetyStock: number
  ): ReorderPointResult {
    // Use maximum expected lead time for safety
    const maxLeadTime = metrics.leadTimeDays + (metrics.leadTimeVariability || 0);
    const leadTimeDemand = demand.averageDailyDemand * maxLeadTime;
    const reorderPoint = Math.ceil(leadTimeDemand + safetyStock);

    // Calculate EOQ
    let eoq: number | undefined;
    if (metrics.orderCost && metrics.holdingCostPerUnit) {
      const annualDemand = demand.averageDailyDemand * 365;
      eoq = this.calculateEOQ(
        annualDemand,
        metrics.orderCost,
        metrics.holdingCostPerUnit
      );
    }

    return {
      sku: demand.sku,
      reorderPoint,
      reorderQuantity: eoq || Math.ceil(leadTimeDemand * 1.5),
      eoq,
      calculation: {
        method: 'eoq',
        inputs: {
          averageDailyDemand: demand.averageDailyDemand,
          leadTimeDays: metrics.leadTimeDays,
          leadTimeVariability: metrics.leadTimeVariability,
          maxLeadTime,
          safetyStock,
          leadTimeDemand,
        },
      },
    };
  }

  /**
   * Calculate total annual inventory cost
   * Helps validate EOQ calculations
   *
   * @param annualDemand - Annual demand
   * @param orderQuantity - Order quantity
   * @param orderCost - Cost per order
   * @param holdingCostPerUnit - Holding cost per unit per year
   * @returns Total cost breakdown
   */
  calculateTotalInventoryCost(
    annualDemand: number,
    orderQuantity: number,
    orderCost: number,
    holdingCostPerUnit: number
  ): {
    orderingCost: number;
    holdingCost: number;
    totalCost: number;
    ordersPerYear: number;
  } {
    const ordersPerYear = annualDemand / orderQuantity;
    const orderingCost = ordersPerYear * orderCost;
    const averageInventory = orderQuantity / 2;
    const holdingCost = averageInventory * holdingCostPerUnit;
    const totalCost = orderingCost + holdingCost;

    return {
      orderingCost,
      holdingCost,
      totalCost,
      ordersPerYear,
    };
  }

  /**
   * Calculate reorder point with seasonality
   * Adjusts for seasonal demand patterns
   *
   * @param demand - Demand forecast with seasonality
   * @param metrics - Supply chain metrics
   * @param safetyStock - Base safety stock
   * @param seasonalFactor - Seasonal adjustment (1.0 = normal)
   * @returns Seasonally adjusted reorder point
   */
  calculateSeasonalReorderPoint(
    demand: DemandForecast,
    metrics: SupplyChainMetrics,
    safetyStock: number,
    seasonalFactor: number = 1.0
  ): ReorderPointResult {
    const adjustedDemand = demand.averageDailyDemand * seasonalFactor;
    const leadTimeDemand = adjustedDemand * metrics.leadTimeDays;
    const adjustedSafetyStock = Math.ceil(safetyStock * seasonalFactor);
    const reorderPoint = Math.ceil(leadTimeDemand + adjustedSafetyStock);

    // Calculate seasonal EOQ
    let eoq: number | undefined;
    if (metrics.orderCost && metrics.holdingCostPerUnit) {
      const annualDemand = adjustedDemand * 365;
      eoq = this.calculateEOQ(
        annualDemand,
        metrics.orderCost,
        metrics.holdingCostPerUnit
      );
    }

    return {
      sku: demand.sku,
      reorderPoint,
      reorderQuantity: eoq || Math.ceil(leadTimeDemand * 2),
      eoq,
      calculation: {
        method: 'eoq',
        inputs: {
          baseDailyDemand: demand.averageDailyDemand,
          adjustedDailyDemand: adjustedDemand,
          seasonalFactor,
          leadTimeDays: metrics.leadTimeDays,
          baseSafetyStock: safetyStock,
          adjustedSafetyStock,
        },
      },
    };
  }

  /**
   * Batch calculate reorder points for multiple SKUs
   *
   * @param demands - Array of demand forecasts
   * @param metrics - Supply chain metrics (can be per-SKU or shared)
   * @param safetyStocks - Map of SKU to safety stock
   * @param method - Calculation method
   * @returns Array of reorder point results
   */
  batchCalculate(
    demands: DemandForecast[],
    metrics: SupplyChainMetrics | Map<string, SupplyChainMetrics>,
    safetyStocks: Map<string, number>,
    method: 'basic' | 'min-max' | 'variable-lead-time' = 'basic'
  ): ReorderPointResult[] {
    return demands.map(demand => {
      const skuMetrics = metrics instanceof Map
        ? metrics.get(demand.sku)
        : metrics;

      const safetyStock = safetyStocks.get(demand.sku) || 0;

      if (!skuMetrics) {
        throw new Error(`No metrics found for SKU: ${demand.sku}`);
      }

      switch (method) {
        case 'basic':
          return this.calculateBasicReorderPoint(demand, skuMetrics, safetyStock);
        case 'min-max':
          return this.calculateMinMaxReorderPoint(demand, skuMetrics, safetyStock);
        case 'variable-lead-time':
          return this.calculateVariableLeadTimeReorderPoint(demand, skuMetrics, safetyStock);
        default:
          return this.calculateBasicReorderPoint(demand, skuMetrics, safetyStock);
      }
    });
  }

  /**
   * Get replenishment recommendations
   * Analyzes current inventory and suggests orders
   *
   * @param currentInventory - Current on-hand quantity
   * @param reorderPoint - Calculated reorder point
   * @param reorderQuantity - Calculated reorder quantity
   * @returns Replenishment recommendation
   */
  getReplenishmentRecommendation(
    currentInventory: number,
    reorderPoint: number,
    reorderQuantity: number
  ): {
    shouldOrder: boolean;
    recommendedQuantity: number;
    urgency: 'critical' | 'high' | 'medium' | 'low' | 'none';
    daysUntilStockout?: number;
    averageDailyDemand?: number;
  } {
    const shouldOrder = currentInventory <= reorderPoint;

    let urgency: 'critical' | 'high' | 'medium' | 'low' | 'none' = 'none';
    if (shouldOrder) {
      const percentOfReorderPoint = currentInventory / reorderPoint;
      if (percentOfReorderPoint <= 0.25) {
        urgency = 'critical';
      } else if (percentOfReorderPoint <= 0.5) {
        urgency = 'high';
      } else if (percentOfReorderPoint <= 0.75) {
        urgency = 'medium';
      } else {
        urgency = 'low';
      }
    }

    return {
      shouldOrder,
      recommendedQuantity: shouldOrder ? reorderQuantity : 0,
      urgency,
    };
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const reorderCalc = new ReorderPointCalculator();
 *
 * // Calculate EOQ
 * const eoq = reorderCalc.calculateEOQ(
 *   10000,  // Annual demand
 *   50,     // Order cost
 *   2.5     // Holding cost per unit
 * );
 *
 * console.log(`EOQ: ${eoq} units`);
 *
 * // Calculate reorder point
 * const result = reorderCalc.calculateBasicReorderPoint(
 *   {
 *     sku: 'WIDGET-001',
 *     averageDailyDemand: 50
 *   },
 *   {
 *     leadTimeDays: 7,
 *     orderCost: 50,
 *     holdingCostPerUnit: 2.5
 *   },
 *   75  // Safety stock
 * );
 *
 * console.log(`Reorder Point: ${result.reorderPoint} units`);
 * console.log(`Reorder Quantity: ${result.reorderQuantity} units`);
 *
 * // Min-Max calculation
 * const minMaxResult = reorderCalc.calculateMinMaxReorderPoint(
 *   { sku: 'WIDGET-002', averageDailyDemand: 100 },
 *   { leadTimeDays: 14 },
 *   150,  // Safety stock
 *   7     // Review period
 * );
 *
 * console.log(`Min: ${minMaxResult.minLevel}, Max: ${minMaxResult.maxLevel}`);
 *
 * // Get replenishment recommendation
 * const recommendation = reorderCalc.getReplenishmentRecommendation(
 *   250,                    // Current inventory
 *   result.reorderPoint,    // Reorder point
 *   result.reorderQuantity  // Reorder quantity
 * );
 *
 * return recommendation;
 */
