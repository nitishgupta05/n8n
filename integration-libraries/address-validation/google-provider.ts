/**
 * Google Maps Address Validation Provider
 * Global address validation using Google Maps API
 */

import {
  AddressInput,
  AddressValidationResult,
  AddressValidationConfig,
  ValidatedAddress,
  ValidationError,
  ValidationWarning,
  GeocodingResult,
} from './types';

export class GoogleAddressProvider {
  private config: AddressValidationConfig;
  private geocodingUrl: string;
  private validationUrl: string;

  constructor(config: AddressValidationConfig) {
    this.config = config;
    this.geocodingUrl = 'https://maps.googleapis.com/maps/api/geocode/json';
    this.validationUrl = 'https://addressvalidation.googleapis.com/v1:validateAddress';
  }

  /**
   * Validate address using Google Address Validation API
   */
  async validateAddress(address: AddressInput): Promise<AddressValidationResult> {
    try {
      const payload = {
        address: {
          regionCode: address.country,
          addressLines: [
            address.street1,
            address.street2,
          ].filter(Boolean),
          locality: address.city,
          administrativeArea: address.state,
          postalCode: address.zipCode,
        },
      };

      const response = await fetch(
        `${this.validationUrl}?key=${this.config.apiKey}`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        throw new Error(`Google API error: ${response.statusText}`);
      }

      const data = await response.json();
      return this.parseValidationResponse(address, data);
    } catch (error) {
      // Fallback to geocoding if validation API fails
      try {
        return await this.validateWithGeocoding(address);
      } catch (geocodeError) {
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
          provider: 'google',
        };
      }
    }
  }

  /**
   * Parse Google Address Validation response
   * @private
   */
  private parseValidationResponse(
    originalAddress: AddressInput,
    data: any
  ): AddressValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    if (!data.result) {
      errors.push({
        code: 'NO_RESULT',
        message: 'Address validation returned no results',
      });

      return {
        valid: false,
        originalAddress,
        errors,
        warnings,
        provider: 'google',
      };
    }

    const result = data.result;
    const verdict = result.verdict;
    const address = result.address;
    const geocode = result.geocode;

    // Check validation verdict
    if (!verdict.addressComplete) {
      warnings.push({
        code: 'INCOMPLETE_ADDRESS',
        message: 'Address appears incomplete',
      });
    }

    if (verdict.hasUnconfirmedComponents) {
      warnings.push({
        code: 'UNCONFIRMED_COMPONENTS',
        message: 'Some address components could not be confirmed',
      });
    }

    if (verdict.hasInferredComponents) {
      warnings.push({
        code: 'INFERRED_COMPONENTS',
        message: 'Some address components were inferred',
      });
    }

    if (verdict.hasReplacedComponents) {
      warnings.push({
        code: 'REPLACED_COMPONENTS',
        message: 'Some address components were replaced',
      });
    }

    // Build validated address
    const postalAddress = address.postalAddress;
    const validatedAddress: ValidatedAddress = {
      street1: postalAddress.addressLines?.[0] || originalAddress.street1,
      street2: postalAddress.addressLines?.[1],
      city: postalAddress.locality || originalAddress.city,
      state: postalAddress.administrativeArea || originalAddress.state,
      zipCode: postalAddress.postalCode || originalAddress.zipCode,
      country: postalAddress.regionCode || originalAddress.country,
      coordinates: geocode?.location
        ? {
            latitude: geocode.location.latitude,
            longitude: geocode.location.longitude,
          }
        : undefined,
    };

    // Calculate confidence
    let confidence = 0;
    if (verdict.addressComplete) confidence += 40;
    if (!verdict.hasUnconfirmedComponents) confidence += 30;
    if (!verdict.hasInferredComponents) confidence += 20;
    if (geocode?.placeId) confidence += 10;

    return {
      valid: verdict.addressComplete && !verdict.hasUnconfirmedComponents,
      originalAddress,
      validatedAddress,
      errors,
      warnings,
      provider: 'google',
      confidence,
    };
  }

  /**
   * Validate using Geocoding API (fallback)
   * @private
   */
  private async validateWithGeocoding(
    address: AddressInput
  ): Promise<AddressValidationResult> {
    const geocode = await this.geocodeAddress(address);
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    if (geocode.accuracy === 'approximate') {
      warnings.push({
        code: 'APPROXIMATE_MATCH',
        message: 'Only approximate address match found',
      });
    }

    return {
      valid: geocode.accuracy === 'rooftop' || geocode.accuracy === 'range',
      originalAddress: address,
      validatedAddress: geocode.address,
      errors,
      warnings,
      provider: 'google',
      confidence: this.getConfidenceFromAccuracy(geocode.accuracy),
    };
  }

  /**
   * Geocode address using Google Geocoding API
   */
  async geocodeAddress(address: AddressInput): Promise<GeocodingResult> {
    const addressString = this.formatAddressString(address);

    const params = new URLSearchParams({
      address: addressString,
      key: this.config.apiKey,
    });

    const response = await fetch(`${this.geocodingUrl}?${params.toString()}`);

    if (!response.ok) {
      throw new Error(`Google Geocoding API error: ${response.statusText}`);
    }

    const data = await response.json();

    if (data.status !== 'OK' || !data.results || data.results.length === 0) {
      throw new Error(`Geocoding failed: ${data.status}`);
    }

    return this.parseGeocodingResponse(data.results[0]);
  }

  /**
   * Parse geocoding response
   * @private
   */
  private parseGeocodingResponse(result: any): GeocodingResult {
    const components = result.address_components;
    const geometry = result.geometry;

    // Extract address components
    const getComponent = (type: string, format: 'long_name' | 'short_name' = 'long_name') => {
      const comp = components.find((c: any) => c.types.includes(type));
      return comp?.[format] || '';
    };

    const validatedAddress: ValidatedAddress = {
      street1: `${getComponent('street_number')} ${getComponent('route')}`.trim(),
      city: getComponent('locality') || getComponent('sublocality'),
      state: getComponent('administrative_area_level_1', 'short_name'),
      zipCode: getComponent('postal_code'),
      country: getComponent('country', 'short_name'),
      coordinates: {
        latitude: geometry.location.lat,
        longitude: geometry.location.lng,
      },
      metadata: {
        county: getComponent('administrative_area_level_2'),
      },
    };

    // Determine accuracy
    let accuracy: 'rooftop' | 'range' | 'geometric' | 'approximate' = 'approximate';
    if (geometry.location_type === 'ROOFTOP') {
      accuracy = 'rooftop';
    } else if (geometry.location_type === 'RANGE_INTERPOLATED') {
      accuracy = 'range';
    } else if (geometry.location_type === 'GEOMETRIC_CENTER') {
      accuracy = 'geometric';
    }

    return {
      address: validatedAddress,
      coordinates: {
        latitude: geometry.location.lat,
        longitude: geometry.location.lng,
      },
      accuracy,
      provider: 'google',
      placeId: result.place_id,
      formattedAddress: result.formatted_address,
    };
  }

  /**
   * Format address as string
   * @private
   */
  private formatAddressString(address: AddressInput): string {
    const parts = [
      address.street1,
      address.street2,
      address.city,
      address.state,
      address.zipCode,
      address.country,
    ].filter(Boolean);

    return parts.join(', ');
  }

  /**
   * Get confidence from accuracy
   * @private
   */
  private getConfidenceFromAccuracy(accuracy: string): number {
    const confidenceMap: Record<string, number> = {
      rooftop: 100,
      range: 85,
      geometric: 70,
      approximate: 50,
    };
    return confidenceMap[accuracy] || 0;
  }

  /**
   * Reverse geocode (coordinates to address)
   */
  async reverseGeocode(
    latitude: number,
    longitude: number
  ): Promise<ValidatedAddress> {
    const params = new URLSearchParams({
      latlng: `${latitude},${longitude}`,
      key: this.config.apiKey,
    });

    const response = await fetch(`${this.geocodingUrl}?${params.toString()}`);

    if (!response.ok) {
      throw new Error(`Google Geocoding API error: ${response.statusText}`);
    }

    const data = await response.json();

    if (data.status !== 'OK' || !data.results || data.results.length === 0) {
      throw new Error(`Reverse geocoding failed: ${data.status}`);
    }

    const geocode = this.parseGeocodingResponse(data.results[0]);
    return geocode.address;
  }

  /**
   * Batch geocode addresses
   */
  async geocodeBatch(addresses: AddressInput[]): Promise<GeocodingResult[]> {
    const results: GeocodingResult[] = [];

    for (const address of addresses) {
      try {
        const result = await this.geocodeAddress(address);
        results.push(result);
      } catch (error) {
        // Skip failed geocodes
      }
    }

    return results;
  }

  /**
   * Calculate distance between two addresses
   */
  async calculateDistance(
    origin: AddressInput,
    destination: AddressInput
  ): Promise<number> {
    const originGeocode = await this.geocodeAddress(origin);
    const destGeocode = await this.geocodeAddress(destination);

    return this.haversineDistance(
      originGeocode.coordinates.latitude,
      originGeocode.coordinates.longitude,
      destGeocode.coordinates.latitude,
      destGeocode.coordinates.longitude
    );
  }

  /**
   * Haversine distance formula
   * @private
   */
  private haversineDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 3959; // Earth's radius in miles
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);

    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) *
        Math.cos(this.toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  /**
   * Convert degrees to radians
   * @private
   */
  private toRad(degrees: number): number {
    return (degrees * Math.PI) / 180;
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const google = new GoogleAddressProvider({
 *   apiKey: $env.GOOGLE_MAPS_API_KEY
 * });
 *
 * // Validate address
 * const result = await google.validateAddress({
 *   street1: '1600 Amphitheatre Parkway',
 *   city: 'Mountain View',
 *   state: 'CA',
 *   zipCode: '94043',
 *   country: 'US'
 * });
 *
 * // Geocode address
 * const geocode = await google.geocodeAddress($json.address);
 * console.log('Coordinates:', geocode.coordinates);
 * console.log('Formatted:', geocode.formattedAddress);
 *
 * // Reverse geocode
 * const address = await google.reverseGeocode(37.4224764, -122.0842499);
 * console.log('Address:', address);
 *
 * // Calculate distance
 * const distance = await google.calculateDistance(
 *   $json.origin,
 *   $json.destination
 * );
 * console.log(`Distance: ${distance.toFixed(2)} miles`);
 *
 * return { result, geocode, address, distance };
 */
