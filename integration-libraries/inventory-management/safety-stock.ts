/**
 * Safety Stock Calculator
 * Calculates optimal safety stock levels using various methods
 */

import { DemandForecast, SupplyChainMetrics, SafetyStockResult } from './types';

/**
 * Safety Stock Calculator Service
 */
export class SafetyStockCalculator {
  /**
   * Z-score lookup table for service levels
   * @private
   */
  private readonly Z_SCORES: Record<number, number> = {
    0.50: 0.00,
    0.80: 0.84,
    0.85: 1.04,
    0.90: 1.28,
    0.95: 1.65,
    0.97: 1.88,
    0.98: 2.05,
    0.99: 2.33,
    0.995: 2.58,
    0.999: 3.09,
  };

  /**
   * Calculate safety stock using fixed days of supply method
   * @param demand - Demand forecast
   * @param daysOfSupply - Number of days to cover
   * @returns Safety stock calculation
   */
  calculateFixedDaysSupply(demand: DemandForecast, daysOfSupply: number): SafetyStockResult {
    const safetyStock = Math.ceil(demand.averageDailyDemand * daysOfSupply);

    return {
      sku: demand.sku,
      safetyStock,
      calculation: {
        method: 'fixed',
        inputs: {
          averageDailyDemand: demand.averageDailyDemand,
          daysOfSupply,
        },
      },
    };
  }

  /**
   * Calculate safety stock using statistical method (King's Formula)
   * Formula: SS = Z × σ × √LT
   * Where:
   * - Z = service level factor (z-score)
   * - σ = standard deviation of demand
   * - LT = lead time in days
   *
   * @param demand - Demand forecast with variability
   * @param metrics - Supply chain metrics
   * @returns Safety stock calculation
   */
  calculateStatistical(
    demand: DemandForecast,
    metrics: SupplyChainMetrics
  ): SafetyStockResult {
    const serviceLevel = metrics.serviceLevel || 0.95;
    const zScore = this.getZScore(serviceLevel);

    // Standard deviation of demand (assume coefficient of variation if not provided)
    const demandStdDev = demand.demandVariability || demand.averageDailyDemand * 0.25;

    // Basic formula: Z × σ × √LT
    const safetyStock = Math.ceil(
      zScore * demandStdDev * Math.sqrt(metrics.leadTimeDays)
    );

    return {
      sku: demand.sku,
      safetyStock,
      calculation: {
        method: 'statistical',
        inputs: {
          serviceLevel,
          demandStdDev,
          leadTimeDays: metrics.leadTimeDays,
        },
        zScore,
      },
    };
  }

  /**
   * Calculate safety stock using Greasley's Method
   * Accounts for both demand and lead time variability
   * Formula: SS = Z × √((LT × σ_d²) + (D² × σ_lt²))
   *
   * @param demand - Demand forecast
   * @param metrics - Supply chain metrics with lead time variability
   * @returns Safety stock calculation
   */
  calculateAdvancedStatistical(
    demand: DemandForecast,
    metrics: SupplyChainMetrics
  ): SafetyStockResult {
    const serviceLevel = metrics.serviceLevel || 0.95;
    const zScore = this.getZScore(serviceLevel);

    const demandStdDev = demand.demandVariability || demand.averageDailyDemand * 0.25;
    const leadTimeStdDev = metrics.leadTimeVariability || metrics.leadTimeDays * 0.15;

    // Greasley's formula
    const variance =
      metrics.leadTimeDays * Math.pow(demandStdDev, 2) +
      Math.pow(demand.averageDailyDemand, 2) * Math.pow(leadTimeStdDev, 2);

    const safetyStock = Math.ceil(zScore * Math.sqrt(variance));

    return {
      sku: demand.sku,
      safetyStock,
      calculation: {
        method: 'statistical',
        inputs: {
          serviceLevel,
          demandStdDev,
          leadTimeDays: metrics.leadTimeDays,
          leadTimeStdDev,
          averageDailyDemand: demand.averageDailyDemand,
        },
        zScore,
      },
    };
  }

  /**
   * Calculate safety stock with seasonality adjustment
   * @param demand - Demand forecast with seasonality
   * @param metrics - Supply chain metrics
   * @param currentSeason - Current seasonal factor (1.0 = normal, >1.0 = peak, <1.0 = low)
   * @returns Safety stock calculation
   */
  calculateWithSeasonality(
    demand: DemandForecast,
    metrics: SupplyChainMetrics,
    currentSeason: number = 1.0
  ): SafetyStockResult {
    // Calculate base safety stock
    const baseResult = this.calculateStatistical(demand, metrics);

    // Apply seasonality factor
    const adjustedSafetyStock = Math.ceil(baseResult.safetyStock * currentSeason);

    return {
      sku: demand.sku,
      safetyStock: adjustedSafetyStock,
      calculation: {
        method: 'statistical',
        inputs: {
          ...baseResult.calculation.inputs,
          seasonalityFactor: currentSeason,
          baseSafetyStock: baseResult.safetyStock,
        },
        zScore: baseResult.calculation.zScore,
      },
    };
  }

  /**
   * Get Z-score for service level
   * @param serviceLevel - Desired service level (0.0 to 1.0)
   * @returns Z-score
   * @private
   */
  private getZScore(serviceLevel: number): number {
    // Check if exact match exists
    if (this.Z_SCORES[serviceLevel]) {
      return this.Z_SCORES[serviceLevel];
    }

    // Find closest service level
    const levels = Object.keys(this.Z_SCORES)
      .map(Number)
      .sort((a, b) => a - b);

    for (let i = 0; i < levels.length - 1; i++) {
      if (serviceLevel >= levels[i] && serviceLevel <= levels[i + 1]) {
        // Linear interpolation
        const lower = levels[i];
        const upper = levels[i + 1];
        const ratio = (serviceLevel - lower) / (upper - lower);
        return this.Z_SCORES[lower] + ratio * (this.Z_SCORES[upper] - this.Z_SCORES[lower]);
      }
    }

    // Default to 95% service level
    return this.Z_SCORES[0.95];
  }

  /**
   * Calculate safety stock for multiple SKUs
   * @param demands - Array of demand forecasts
   * @param metrics - Supply chain metrics (can be per-SKU or shared)
   * @param method - Calculation method to use
   * @returns Array of safety stock results
   */
  batchCalculate(
    demands: DemandForecast[],
    metrics: SupplyChainMetrics | Map<string, SupplyChainMetrics>,
    method: 'fixed' | 'statistical' | 'advanced' = 'statistical'
  ): SafetyStockResult[] {
    return demands.map(demand => {
      const skuMetrics = metrics instanceof Map
        ? metrics.get(demand.sku)
        : metrics;

      if (!skuMetrics) {
        throw new Error(`No metrics found for SKU: ${demand.sku}`);
      }

      switch (method) {
        case 'fixed':
          return this.calculateFixedDaysSupply(demand, skuMetrics.leadTimeDays);
        case 'statistical':
          return this.calculateStatistical(demand, skuMetrics);
        case 'advanced':
          return this.calculateAdvancedStatistical(demand, skuMetrics);
        default:
          return this.calculateStatistical(demand, skuMetrics);
      }
    });
  }

  /**
   * Get recommended service level based on item classification
   * @param classification - ABC/XYZ classification
   * @returns Recommended service level
   */
  getRecommendedServiceLevel(classification: 'A' | 'B' | 'C'): number {
    const levels = {
      A: 0.98, // High value items
      B: 0.95, // Medium value items
      C: 0.90, // Low value items
    };
    return levels[classification] || 0.95;
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const safetyCalc = new SafetyStockCalculator();
 *
 * // Basic statistical calculation
 * const result = safetyCalc.calculateStatistical(
 *   {
 *     sku: 'WIDGET-001',
 *     averageDailyDemand: 50,
 *     demandVariability: 15
 *   },
 *   {
 *     leadTimeDays: 7,
 *     serviceLevel: 0.95
 *   }
 * );
 *
 * console.log(`Safety Stock: ${result.safetyStock} units`);
 *
 * // Advanced calculation with lead time variability
 * const advancedResult = safetyCalc.calculateAdvancedStatistical(
 *   {
 *     sku: 'WIDGET-002',
 *     averageDailyDemand: 100,
 *     demandVariability: 25
 *   },
 *   {
 *     leadTimeDays: 14,
 *     leadTimeVariability: 3,
 *     serviceLevel: 0.98
 *   }
 * );
 *
 * // Batch calculation for multiple SKUs
 * const batchResults = safetyCalc.batchCalculate(
 *   $json.demands,
 *   {
 *     leadTimeDays: 7,
 *     serviceLevel: 0.95
 *   },
 *   'advanced'
 * );
 *
 * return batchResults;
 */
