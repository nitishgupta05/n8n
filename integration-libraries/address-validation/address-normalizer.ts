/**
 * Address Normalization Service
 * Provides unified interface for multiple address validation providers
 */

import {
  AddressInput,
  AddressValidationResult,
  AddressValidationConfig,
  AddressProvider,
  ValidatedAddress,
} from './types';
import { SmartyStreetsProvider } from './smartystreets-provider';
import { GoogleAddressProvider } from './google-provider';
import { USPSAddressProvider } from './usps-provider';

export interface NormalizerConfig {
  primaryProvider: AddressProvider;
  fallbackProviders?: AddressProvider[];
  configs: Partial<Record<AddressProvider, AddressValidationConfig>>;
  enableFallback?: boolean;
}

/**
 * Address Normalizer - Unified validation across providers
 */
export class AddressNormalizer {
  private providers: Map<AddressProvider, any>;
  private primaryProvider: AddressProvider;
  private fallbackProviders: AddressProvider[];
  private enableFallback: boolean;

  constructor(config: NormalizerConfig) {
    this.providers = new Map();
    this.primaryProvider = config.primaryProvider;
    this.fallbackProviders = config.fallbackProviders || [];
    this.enableFallback = config.enableFallback !== false;

    // Initialize providers
    if (config.configs.smartystreets) {
      this.providers.set(
        'smartystreets',
        new SmartyStreetsProvider(config.configs.smartystreets)
      );
    }

    if (config.configs.google) {
      this.providers.set(
        'google',
        new GoogleAddressProvider(config.configs.google)
      );
    }

    if (config.configs.usps) {
      this.providers.set(
        'usps',
        new USPSAddressProvider(config.configs.usps)
      );
    }
  }

  /**
   * Normalize address using primary provider with fallback
   */
  async normalizeAddress(address: AddressInput): Promise<AddressValidationResult> {
    // Try primary provider
    const primaryResult = await this.validateWithProvider(
      this.primaryProvider,
      address
    );

    if (primaryResult.valid || !this.enableFallback) {
      return primaryResult;
    }

    // Try fallback providers
    for (const provider of this.fallbackProviders) {
      const fallbackResult = await this.validateWithProvider(provider, address);

      if (fallbackResult.valid) {
        // Add note about fallback
        fallbackResult.warnings = [
          ...(fallbackResult.warnings || []),
          {
            code: 'FALLBACK_PROVIDER',
            message: `Primary provider failed, used ${provider} instead`,
          },
        ];
        return fallbackResult;
      }
    }

    // Return primary result if all fallbacks failed
    return primaryResult;
  }

  /**
   * Validate with specific provider
   * @private
   */
  private async validateWithProvider(
    providerName: AddressProvider,
    address: AddressInput
  ): Promise<AddressValidationResult> {
    const provider = this.providers.get(providerName);

    if (!provider) {
      return {
        valid: false,
        originalAddress: address,
        errors: [
          {
            code: 'PROVIDER_NOT_CONFIGURED',
            message: `Provider ${providerName} is not configured`,
          },
        ],
        warnings: [],
        provider: providerName,
      };
    }

    try {
      return await provider.validateAddress(address);
    } catch (error) {
      return {
        valid: false,
        originalAddress: address,
        errors: [
          {
            code: 'PROVIDER_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
          },
        ],
        warnings: [],
        provider: providerName,
      };
    }
  }

  /**
   * Validate with all providers and compare results
   */
  async validateWithAllProviders(
    address: AddressInput
  ): Promise<Map<AddressProvider, AddressValidationResult>> {
    const results = new Map<AddressProvider, AddressValidationResult>();

    const providerPromises = Array.from(this.providers.keys()).map(
      async (providerName) => {
        const result = await this.validateWithProvider(providerName, address);
        results.set(providerName, result);
      }
    );

    await Promise.allSettled(providerPromises);

    return results;
  }

  /**
   * Get best validation result from multiple providers
   */
  async getBestValidation(address: AddressInput): Promise<AddressValidationResult> {
    const results = await this.validateWithAllProviders(address);

    let bestResult: AddressValidationResult | null = null;
    let bestConfidence = -1;

    for (const result of results.values()) {
      const confidence = result.confidence || 0;

      if (result.valid && confidence > bestConfidence) {
        bestConfidence = confidence;
        bestResult = result;
      }
    }

    // If no valid result, return highest confidence invalid result
    if (!bestResult) {
      for (const result of results.values()) {
        const confidence = result.confidence || 0;
        if (confidence > bestConfidence) {
          bestConfidence = confidence;
          bestResult = result;
        }
      }
    }

    return bestResult || {
      valid: false,
      originalAddress: address,
      errors: [{ code: 'NO_RESULTS', message: 'No validation results' }],
      warnings: [],
      provider: 'none',
    };
  }

  /**
   * Standardize address format
   */
  standardizeFormat(address: ValidatedAddress): ValidatedAddress {
    return {
      ...address,
      street1: this.capitalizeWords(address.street1),
      street2: address.street2 ? this.capitalizeWords(address.street2) : undefined,
      city: this.capitalizeWords(address.city),
      state: address.state.toUpperCase(),
      zipCode: this.formatZipCode(address.zipCode),
      country: address.country.toUpperCase(),
    };
  }

  /**
   * Capitalize words in string
   * @private
   */
  private capitalizeWords(str: string): string {
    return str
      .toLowerCase()
      .split(' ')
      .map(word => {
        // Handle special cases
        if (['po', 'apt', 'ste', 'rm', 'fl'].includes(word)) {
          return word.toUpperCase();
        }
        return word.charAt(0).toUpperCase() + word.slice(1);
      })
      .join(' ');
  }

  /**
   * Format ZIP code
   * @private
   */
  private formatZipCode(zip: string): string {
    const digits = zip.replace(/\D/g, '');

    if (digits.length >= 9) {
      return `${digits.substring(0, 5)}-${digits.substring(5, 9)}`;
    } else if (digits.length >= 5) {
      return digits.substring(0, 5);
    }

    return zip;
  }

  /**
   * Compare two addresses for similarity
   */
  compareAddresses(
    address1: AddressInput,
    address2: AddressInput
  ): {
    similarity: number;
    differences: string[];
  } {
    const differences: string[] = [];
    let matches = 0;
    const totalFields = 6;

    // Normalize for comparison
    const normalize = (str: string) => str.toLowerCase().replace(/[^\w]/g, '');

    if (normalize(address1.street1) === normalize(address2.street1)) {
      matches++;
    } else {
      differences.push('street1');
    }

    if (normalize(address1.city) === normalize(address2.city)) {
      matches++;
    } else {
      differences.push('city');
    }

    if (normalize(address1.state) === normalize(address2.state)) {
      matches++;
    } else {
      differences.push('state');
    }

    if (normalize(address1.zipCode) === normalize(address2.zipCode)) {
      matches++;
    } else {
      differences.push('zipCode');
    }

    if (normalize(address1.country) === normalize(address2.country)) {
      matches++;
    } else {
      differences.push('country');
    }

    const street2Match =
      normalize(address1.street2 || '') === normalize(address2.street2 || '');
    if (street2Match) {
      matches++;
    } else if (address1.street2 || address2.street2) {
      differences.push('street2');
    }

    return {
      similarity: (matches / totalFields) * 100,
      differences,
    };
  }

  /**
   * Batch normalize addresses
   */
  async normalizeBatch(addresses: AddressInput[]): Promise<AddressValidationResult[]> {
    const results: AddressValidationResult[] = [];

    for (const address of addresses) {
      const result = await this.normalizeAddress(address);
      results.push(result);
    }

    return results;
  }

  /**
   * Get normalization statistics
   */
  getNormalizationStats(
    results: AddressValidationResult[]
  ): {
    total: number;
    valid: number;
    invalid: number;
    validationRate: number;
    providers: Map<string, number>;
    averageConfidence: number;
  } {
    const providers = new Map<string, number>();
    let totalConfidence = 0;
    let confidenceCount = 0;

    for (const result of results) {
      const count = providers.get(result.provider) || 0;
      providers.set(result.provider, count + 1);

      if (result.confidence !== undefined) {
        totalConfidence += result.confidence;
        confidenceCount++;
      }
    }

    const valid = results.filter(r => r.valid).length;
    const invalid = results.length - valid;

    return {
      total: results.length,
      valid,
      invalid,
      validationRate: results.length > 0 ? (valid / results.length) * 100 : 0,
      providers,
      averageConfidence: confidenceCount > 0 ? totalConfidence / confidenceCount : 0,
    };
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const normalizer = new AddressNormalizer({
 *   primaryProvider: 'smartystreets',
 *   fallbackProviders: ['google', 'usps'],
 *   enableFallback: true,
 *   configs: {
 *     smartystreets: { apiKey: $env.SMARTYSTREETS_AUTH_ID },
 *     google: { apiKey: $env.GOOGLE_MAPS_API_KEY },
 *     usps: { apiKey: $env.USPS_USER_ID }
 *   }
 * });
 *
 * // Normalize address with fallback
 * const result = await normalizer.normalizeAddress($json.address);
 *
 * if (result.valid) {
 *   console.log('Normalized:', result.validatedAddress);
 *   console.log('Confidence:', result.confidence);
 * } else {
 *   console.error('Validation failed:', result.errors);
 * }
 *
 * // Get best result from all providers
 * const best = await normalizer.getBestValidation($json.address);
 * console.log('Best provider:', best.provider);
 *
 * // Compare addresses
 * const comparison = normalizer.compareAddresses(
 *   $json.originalAddress,
 *   result.validatedAddress
 * );
 * console.log(`Similarity: ${comparison.similarity}%`);
 *
 * // Batch normalization
 * const batchResults = await normalizer.normalizeBatch($json.addresses);
 * const stats = normalizer.getNormalizationStats(batchResults);
 * console.log(`Validation rate: ${stats.validationRate.toFixed(1)}%`);
 *
 * return { result, comparison, stats };
 */
