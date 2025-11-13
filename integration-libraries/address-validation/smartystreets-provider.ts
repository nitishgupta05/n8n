/**
 * SmartyStreets Address Validation Provider
 * High-accuracy US address validation and verification
 */

import {
  AddressInput,
  AddressValidationResult,
  AddressValidationConfig,
  ValidatedAddress,
  ValidationError,
  ValidationWarning,
} from './types';

export class SmartyStreetsProvider {
  private config: AddressValidationConfig;
  private baseUrl: string;

  constructor(config: AddressValidationConfig) {
    this.config = config;
    this.baseUrl = 'https://us-street.api.smartystreets.com/street-address';
  }

  /**
   * Validate US address using SmartyStreets
   */
  async validateAddress(address: AddressInput): Promise<AddressValidationResult> {
    try {
      const params = new URLSearchParams({
        'auth-id': this.config.apiKey,
        street: address.street1,
        street2: address.street2 || '',
        city: address.city,
        state: address.state,
        zipcode: address.zipCode,
        match: 'strict',
      });

      const response = await fetch(`${this.baseUrl}?${params.toString()}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!response.ok) {
        throw new Error(`SmartyStreets API error: ${response.statusText}`);
      }

      const data = await response.json();
      return this.parseResponse(address, data);
    } catch (error) {
      return {
        valid: false,
        originalAddress: address,
        errors: [
          {
            code: 'API_ERROR',
            message: error instanceof Error ? error.message : 'Unknown error',
          },
        ],
        warnings: [],
        provider: 'smartystreets',
      };
    }
  }

  /**
   * Parse SmartyStreets response
   * @private
   */
  private parseResponse(
    originalAddress: AddressInput,
    data: any[]
  ): AddressValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    // No results means address could not be validated
    if (!data || data.length === 0) {
      errors.push({
        code: 'INVALID_ADDRESS',
        message: 'Address could not be validated',
      });

      return {
        valid: false,
        originalAddress,
        errors,
        warnings,
        provider: 'smartystreets',
      };
    }

    const result = data[0];
    const components = result.components;
    const metadata = result.metadata;
    const analysis = result.analysis;

    // Check for warnings
    if (analysis.dpv_footnotes) {
      const footnotes = analysis.dpv_footnotes;

      if (footnotes.includes('AA')) {
        // ZIP+4 matched, good
      }

      if (footnotes.includes('A1')) {
        warnings.push({
          code: 'ZIP_CORRECTION',
          message: 'ZIP code was corrected',
        });
      }

      if (footnotes.includes('M1') || footnotes.includes('M3')) {
        warnings.push({
          code: 'MISSING_UNIT',
          message: 'Address may be missing secondary unit number',
        });
      }

      if (footnotes.includes('RR')) {
        warnings.push({
          code: 'RURAL_ROUTE',
          message: 'Rural route address',
        });
      }
    }

    // Build validated address
    const validatedAddress: ValidatedAddress = {
      street1: result.delivery_line_1,
      street2: result.delivery_line_2,
      city: components.city_name,
      state: components.state_abbreviation,
      zipCode: components.zipcode,
      zipPlus4: components.plus4_code,
      country: 'US',
      coordinates: {
        latitude: parseFloat(metadata.latitude),
        longitude: parseFloat(metadata.longitude),
      },
      metadata: {
        deliveryPoint: components.delivery_point,
        carrierRoute: metadata.carrier_route,
        county: metadata.county_name,
        timezone: metadata.time_zone,
      },
    };

    // Multiple results suggest ambiguity
    const suggestions: ValidatedAddress[] = data.slice(1).map(r => ({
      street1: r.delivery_line_1,
      street2: r.delivery_line_2,
      city: r.components.city_name,
      state: r.components.state_abbreviation,
      zipCode: r.components.zipcode,
      zipPlus4: r.components.plus4_code,
      country: 'US',
      coordinates: {
        latitude: parseFloat(r.metadata.latitude),
        longitude: parseFloat(r.metadata.longitude),
      },
    }));

    return {
      valid: analysis.dpv_match_code === 'Y',
      originalAddress,
      validatedAddress,
      suggestions: suggestions.length > 0 ? suggestions : undefined,
      errors,
      warnings,
      provider: 'smartystreets',
      confidence: analysis.dpv_match_code === 'Y' ? 100 : 50,
    };
  }

  /**
   * Batch validate multiple addresses
   */
  async validateBatch(addresses: AddressInput[]): Promise<AddressValidationResult[]> {
    const results: AddressValidationResult[] = [];

    for (const address of addresses) {
      const result = await this.validateAddress(address);
      results.push(result);
    }

    return results;
  }

  /**
   * Validate and get standardized address
   */
  async standardizeAddress(address: AddressInput): Promise<ValidatedAddress | null> {
    const result = await this.validateAddress(address);

    if (result.valid && result.validatedAddress) {
      return result.validatedAddress;
    }

    return null;
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const smartystreets = new SmartyStreetsProvider({
 *   apiKey: $env.SMARTYSTREETS_AUTH_ID
 * });
 *
 * const result = await smartystreets.validateAddress({
 *   street1: '1 Santa Claus Ln',
 *   city: 'North Pole',
 *   state: 'AK',
 *   zipCode: '99705',
 *   country: 'US'
 * });
 *
 * if (result.valid) {
 *   console.log('Valid address:', result.validatedAddress);
 *   console.log('Coordinates:', result.validatedAddress?.coordinates);
 * } else {
 *   console.error('Invalid address:', result.errors);
 * }
 *
 * // Standardize address
 * const standardized = await smartystreets.standardizeAddress($json.address);
 *
 * return { original: $json.address, standardized, result };
 */
