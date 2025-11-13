/**
 * USPS Address Validation Provider
 * US-only address validation using USPS Web Tools API
 */

import {
  AddressInput,
  AddressValidationResult,
  AddressValidationConfig,
  ValidatedAddress,
  ValidationError,
  ValidationWarning,
} from './types';

export class USPSAddressProvider {
  private config: AddressValidationConfig;
  private baseUrl: string;

  constructor(config: AddressValidationConfig) {
    this.config = config;
    this.baseUrl = 'https://secure.shippingapis.com/ShippingAPI.dll';
  }

  /**
   * Validate US address using USPS
   */
  async validateAddress(address: AddressInput): Promise<AddressValidationResult> {
    if (address.country !== 'US') {
      return {
        valid: false,
        originalAddress: address,
        errors: [
          {
            code: 'UNSUPPORTED_COUNTRY',
            message: 'USPS only supports US addresses',
          },
        ],
        warnings: [],
        provider: 'usps',
      };
    }

    try {
      const xml = this.buildValidationXML(address);
      const params = new URLSearchParams({
        API: 'Verify',
        XML: xml,
      });

      const response = await fetch(`${this.baseUrl}?${params.toString()}`);

      if (!response.ok) {
        throw new Error(`USPS API error: ${response.statusText}`);
      }

      const xmlText = await response.text();
      return this.parseResponse(address, xmlText);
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
        provider: 'usps',
      };
    }
  }

  /**
   * Build XML for USPS validation request
   * @private
   */
  private buildValidationXML(address: AddressInput): string {
    return `
      <AddressValidateRequest USERID="${this.config.apiKey}">
        <Revision>1</Revision>
        <Address ID="0">
          <Address1>${this.escapeXML(address.street2 || '')}</Address1>
          <Address2>${this.escapeXML(address.street1)}</Address2>
          <City>${this.escapeXML(address.city)}</City>
          <State>${this.escapeXML(address.state)}</State>
          <Zip5>${address.zipCode.substring(0, 5)}</Zip5>
          <Zip4></Zip4>
        </Address>
      </AddressValidateRequest>
    `.trim();
  }

  /**
   * Parse USPS XML response
   * @private
   */
  private parseResponse(
    originalAddress: AddressInput,
    xml: string
  ): AddressValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];

    // Check for error response
    if (xml.includes('<Error>')) {
      const errorNumber = this.extractXMLValue(xml, 'Number');
      const errorDescription = this.extractXMLValue(xml, 'Description');

      errors.push({
        code: `USPS_ERROR_${errorNumber}`,
        message: errorDescription || 'USPS validation error',
      });

      return {
        valid: false,
        originalAddress,
        errors,
        warnings,
        provider: 'usps',
      };
    }

    // Extract validated address components
    const address1 = this.extractXMLValue(xml, 'Address1'); // Apt/Suite
    const address2 = this.extractXMLValue(xml, 'Address2'); // Street
    const city = this.extractXMLValue(xml, 'City');
    const state = this.extractXMLValue(xml, 'State');
    const zip5 = this.extractXMLValue(xml, 'Zip5');
    const zip4 = this.extractXMLValue(xml, 'Zip4');

    // Check for return text (warnings)
    const returnText = this.extractXMLValue(xml, 'ReturnText');
    if (returnText) {
      if (returnText.includes('Default address')) {
        warnings.push({
          code: 'DEFAULT_ADDRESS',
          message: 'Default address was used for missing information',
        });
      } else if (returnText.includes('Multiple addresses')) {
        warnings.push({
          code: 'MULTIPLE_MATCHES',
          message: 'Multiple addresses matched, using best match',
        });
      }
    }

    // Check for DPV (Delivery Point Validation)
    const dpvConfirmation = this.extractXMLValue(xml, 'DPVConfirmation');
    if (dpvConfirmation === 'N') {
      warnings.push({
        code: 'DPV_NOT_CONFIRMED',
        message: 'Address could not be confirmed as deliverable',
      });
    }

    // Build validated address
    const validatedAddress: ValidatedAddress = {
      street1: address2,
      street2: address1 || undefined,
      city,
      state,
      zipCode: zip5,
      zipPlus4: zip4 || undefined,
      country: 'US',
      metadata: {
        deliveryPoint: this.extractXMLValue(xml, 'DeliveryPoint'),
        carrierRoute: this.extractXMLValue(xml, 'CarrierRoute'),
      },
    };

    // Calculate confidence
    let confidence = 70;
    if (dpvConfirmation === 'Y') confidence += 20;
    if (zip4) confidence += 10;

    return {
      valid: dpvConfirmation === 'Y' || dpvConfirmation === 'S',
      originalAddress,
      validatedAddress,
      errors,
      warnings,
      provider: 'usps',
      confidence,
    };
  }

  /**
   * Extract value from XML string
   * @private
   */
  private extractXMLValue(xml: string, tag: string): string {
    const regex = new RegExp(`<${tag}>(.*?)</${tag}>`, 's');
    const match = xml.match(regex);
    return match ? match[1].trim() : '';
  }

  /**
   * Escape XML special characters
   * @private
   */
  private escapeXML(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  /**
   * Validate ZIP code format
   */
  validateZipCode(zipCode: string): boolean {
    // ZIP format: 5 digits or 5+4 format
    const zipRegex = /^\d{5}(-\d{4})?$/;
    return zipRegex.test(zipCode);
  }

  /**
   * Standardize ZIP code format
   */
  standardizeZipCode(zipCode: string): string {
    // Remove all non-digits
    const digits = zipCode.replace(/\D/g, '');

    if (digits.length >= 9) {
      // ZIP+4 format
      return `${digits.substring(0, 5)}-${digits.substring(5, 9)}`;
    } else if (digits.length >= 5) {
      // ZIP5 format
      return digits.substring(0, 5);
    }

    return zipCode; // Return original if invalid
  }

  /**
   * Lookup city and state by ZIP code
   */
  async lookupCityState(zipCode: string): Promise<{ city: string; state: string } | null> {
    try {
      const xml = `
        <CityStateLookupRequest USERID="${this.config.apiKey}">
          <ZipCode ID="0">
            <Zip5>${zipCode.substring(0, 5)}</Zip5>
          </ZipCode>
        </CityStateLookupRequest>
      `.trim();

      const params = new URLSearchParams({
        API: 'CityStateLookup',
        XML: xml,
      });

      const response = await fetch(`${this.baseUrl}?${params.toString()}`);

      if (!response.ok) {
        throw new Error(`USPS API error: ${response.statusText}`);
      }

      const xmlText = await response.text();

      if (xmlText.includes('<Error>')) {
        return null;
      }

      const city = this.extractXMLValue(xmlText, 'City');
      const state = this.extractXMLValue(xmlText, 'State');

      return city && state ? { city, state } : null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Batch validate addresses
   */
  async validateBatch(addresses: AddressInput[]): Promise<AddressValidationResult[]> {
    const results: AddressValidationResult[] = [];

    // USPS allows up to 5 addresses per request
    const batchSize = 5;

    for (let i = 0; i < addresses.length; i += batchSize) {
      const batch = addresses.slice(i, i + batchSize);

      for (const address of batch) {
        const result = await this.validateAddress(address);
        results.push(result);
      }
    }

    return results;
  }

  /**
   * Check if address is deliverable
   */
  async isDeliverable(address: AddressInput): Promise<boolean> {
    const result = await this.validateAddress(address);
    return result.valid;
  }

  /**
   * Get standardized address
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
 * const usps = new USPSAddressProvider({
 *   apiKey: $env.USPS_USER_ID
 * });
 *
 * // Validate address
 * const result = await usps.validateAddress({
 *   street1: '6406 Ivy Lane',
 *   city: 'Greenbelt',
 *   state: 'MD',
 *   zipCode: '20770',
 *   country: 'US'
 * });
 *
 * if (result.valid) {
 *   console.log('Valid address:', result.validatedAddress);
 *   console.log('ZIP+4:', result.validatedAddress?.zipPlus4);
 * } else {
 *   console.error('Errors:', result.errors);
 * }
 *
 * if (result.warnings.length > 0) {
 *   console.warn('Warnings:', result.warnings);
 * }
 *
 * // Lookup city/state by ZIP
 * const cityState = await usps.lookupCityState('20770');
 * console.log(cityState); // { city: 'GREENBELT', state: 'MD' }
 *
 * // Validate ZIP code format
 * const isValidZip = usps.validateZipCode('20770-1234');
 * console.log('Valid ZIP:', isValidZip);
 *
 * // Standardize ZIP
 * const standardZip = usps.standardizeZipCode('207701234');
 * console.log('Standardized:', standardZip); // '20770-1234'
 *
 * return result;
 */
