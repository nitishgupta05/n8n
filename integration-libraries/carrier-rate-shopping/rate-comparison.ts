/**
 * Unified Rate Comparison Service
 * Compare rates across multiple carriers and find the best option
 */

import { FedExClient } from './fedex-client';
import { UPSClient } from './ups-client';
import { USPSClient } from './usps-client';
import { ShipmentRequest, RateQuote, CarrierConfig, RateShoppingError } from './types';

export interface RateComparisonConfig {
  fedex?: CarrierConfig;
  ups?: CarrierConfig;
  usps?: CarrierConfig;
  enableParallelRequests?: boolean;
  timeout?: number; // milliseconds
}

export interface RateComparisonResult {
  quotes: RateQuote[];
  errors: RateShoppingError[];
  bestRate?: RateQuote;
  fastestRate?: RateQuote;
  summary: {
    totalQuotes: number;
    carrierCount: number;
    priceRange: {
      min: number;
      max: number;
    };
  };
}

export type SortBy = 'price' | 'speed' | 'carrier';
export type FilterOptions = {
  maxPrice?: number;
  minPrice?: number;
  carriers?: string[];
  services?: string[];
  maxDays?: number;
};

/**
 * Multi-carrier rate shopping service
 */
export class RateComparisonService {
  private fedexClient?: FedExClient;
  private upsClient?: UPSClient;
  private uspsClient?: USPSClient;
  private config: RateComparisonConfig;

  /**
   * Initialize rate comparison service with carrier configurations
   * @param config - Configuration for all carriers
   */
  constructor(config: RateComparisonConfig) {
    this.config = config;

    if (config.fedex) {
      this.fedexClient = new FedExClient(config.fedex);
    }
    if (config.ups) {
      this.upsClient = new UPSClient(config.ups);
    }
    if (config.usps) {
      this.uspsClient = new USPSClient(config.usps);
    }
  }

  /**
   * Get rates from all configured carriers
   * @param request - Shipment request details
   * @returns Comparison result with all quotes
   */
  async compareRates(request: ShipmentRequest): Promise<RateComparisonResult> {
    const quotes: RateQuote[] = [];
    const errors: RateShoppingError[] = [];

    // Collect rate requests
    const rateRequests: Promise<void>[] = [];

    if (this.fedexClient) {
      rateRequests.push(
        this.getRatesWithErrorHandling(
          'FedEx',
          () => this.fedexClient!.getRates(request),
          quotes,
          errors
        )
      );
    }

    if (this.upsClient) {
      rateRequests.push(
        this.getRatesWithErrorHandling(
          'UPS',
          () => this.upsClient!.getRates(request),
          quotes,
          errors
        )
      );
    }

    if (this.uspsClient) {
      rateRequests.push(
        this.getRatesWithErrorHandling(
          'USPS',
          () => this.uspsClient!.getRates(request),
          quotes,
          errors
        )
      );
    }

    // Execute requests (parallel or sequential based on config)
    if (this.config.enableParallelRequests !== false) {
      await Promise.allSettled(rateRequests);
    } else {
      for (const request of rateRequests) {
        await request.catch(() => {}); // Errors already handled
      }
    }

    // Calculate summary statistics
    const prices = quotes.map(q => q.price).filter(p => p > 0);
    const priceRange = {
      min: prices.length > 0 ? Math.min(...prices) : 0,
      max: prices.length > 0 ? Math.max(...prices) : 0,
    };

    const bestRate = this.findBestRate(quotes, 'price');
    const fastestRate = this.findBestRate(quotes, 'speed');

    return {
      quotes,
      errors,
      bestRate,
      fastestRate,
      summary: {
        totalQuotes: quotes.length,
        carrierCount: new Set(quotes.map(q => q.carrier)).size,
        priceRange,
      },
    };
  }

  /**
   * Get rates from a carrier with error handling
   * @private
   */
  private async getRatesWithErrorHandling(
    carrier: string,
    getRates: () => Promise<RateQuote[]>,
    quotes: RateQuote[],
    errors: RateShoppingError[]
  ): Promise<void> {
    try {
      const carrierQuotes = await getRates();
      quotes.push(...carrierQuotes);
    } catch (error) {
      errors.push({
        carrier,
        error: error instanceof Error ? error.message : 'Unknown error',
      });
    }
  }

  /**
   * Find the best rate based on criteria
   * @param quotes - Array of rate quotes
   * @param sortBy - Sort criteria
   * @returns Best rate quote
   */
  private findBestRate(quotes: RateQuote[], sortBy: 'price' | 'speed'): RateQuote | undefined {
    if (quotes.length === 0) return undefined;

    if (sortBy === 'price') {
      return quotes.reduce((best, current) =>
        current.price < best.price ? current : best
      );
    } else {
      // Sort by speed (estimated days)
      const quotesWithDays = quotes.filter(q => q.estimatedDays !== undefined);
      if (quotesWithDays.length === 0) return undefined;

      return quotesWithDays.reduce((fastest, current) =>
        (current.estimatedDays || Infinity) < (fastest.estimatedDays || Infinity)
          ? current
          : fastest
      );
    }
  }

  /**
   * Sort quotes by specified criteria
   * @param quotes - Array of rate quotes
   * @param sortBy - Sort criteria
   * @returns Sorted array of quotes
   */
  sortQuotes(quotes: RateQuote[], sortBy: SortBy = 'price'): RateQuote[] {
    const sorted = [...quotes];

    switch (sortBy) {
      case 'price':
        return sorted.sort((a, b) => a.price - b.price);

      case 'speed':
        return sorted.sort((a, b) => {
          const aDays = a.estimatedDays ?? Infinity;
          const bDays = b.estimatedDays ?? Infinity;
          return aDays - bDays;
        });

      case 'carrier':
        return sorted.sort((a, b) => a.carrier.localeCompare(b.carrier));

      default:
        return sorted;
    }
  }

  /**
   * Filter quotes based on criteria
   * @param quotes - Array of rate quotes
   * @param filters - Filter options
   * @returns Filtered array of quotes
   */
  filterQuotes(quotes: RateQuote[], filters: FilterOptions): RateQuote[] {
    let filtered = [...quotes];

    if (filters.maxPrice !== undefined) {
      filtered = filtered.filter(q => q.price <= filters.maxPrice!);
    }

    if (filters.minPrice !== undefined) {
      filtered = filtered.filter(q => q.price >= filters.minPrice!);
    }

    if (filters.carriers && filters.carriers.length > 0) {
      filtered = filtered.filter(q => filters.carriers!.includes(q.carrier));
    }

    if (filters.services && filters.services.length > 0) {
      filtered = filtered.filter(q =>
        filters.services!.some(s =>
          q.service.toLowerCase().includes(s.toLowerCase()) ||
          q.serviceCode.toLowerCase().includes(s.toLowerCase())
        )
      );
    }

    if (filters.maxDays !== undefined) {
      filtered = filtered.filter(q =>
        q.estimatedDays !== undefined && q.estimatedDays <= filters.maxDays!
      );
    }

    return filtered;
  }

  /**
   * Get savings comparison
   * @param quotes - Array of rate quotes
   * @returns Savings analysis
   */
  getSavingsAnalysis(quotes: RateQuote[]) {
    if (quotes.length < 2) {
      return { savings: 0, percentage: 0 };
    }

    const sorted = this.sortQuotes(quotes, 'price');
    const cheapest = sorted[0].price;
    const mostExpensive = sorted[sorted.length - 1].price;
    const savings = mostExpensive - cheapest;
    const percentage = (savings / mostExpensive) * 100;

    return {
      cheapest: sorted[0],
      mostExpensive: sorted[sorted.length - 1],
      savings,
      percentage: Math.round(percentage * 100) / 100,
    };
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const rateService = new RateComparisonService({
 *   fedex: {
 *     apiKey: $env.FEDEX_API_KEY,
 *     apiSecret: $env.FEDEX_API_SECRET,
 *     accountNumber: $env.FEDEX_ACCOUNT_NUMBER,
 *     environment: 'production'
 *   },
 *   ups: {
 *     apiKey: $env.UPS_CLIENT_ID,
 *     apiSecret: $env.UPS_CLIENT_SECRET,
 *     accountNumber: $env.UPS_ACCOUNT_NUMBER,
 *     environment: 'production'
 *   },
 *   usps: {
 *     userId: $env.USPS_USER_ID,
 *     environment: 'production'
 *   },
 *   enableParallelRequests: true
 * });
 *
 * const result = await rateService.compareRates({
 *   origin: $json.origin,
 *   destination: $json.destination,
 *   packages: $json.packages
 * });
 *
 * // Get the cheapest rate
 * const cheapest = result.bestRate;
 *
 * // Filter for ground services only
 * const groundRates = rateService.filterQuotes(result.quotes, {
 *   services: ['ground']
 * });
 *
 * // Calculate savings
 * const savings = rateService.getSavingsAnalysis(result.quotes);
 *
 * return {
 *   bestRate: cheapest,
 *   groundRates,
 *   savings,
 *   summary: result.summary
 * };
 */
