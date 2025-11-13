/**
 * FedEx API Client
 * Provides rate shopping functionality for FedEx shipping services
 */

import { Address, Package, ShipmentRequest, RateQuote, CarrierConfig } from './types';

export class FedExClient {
  private config: CarrierConfig;
  private baseUrl: string;

  /**
   * Initialize FedEx client
   * @param config - FedEx API configuration
   */
  constructor(config: CarrierConfig) {
    this.config = config;
    this.baseUrl = config.environment === 'production'
      ? 'https://apis.fedex.com'
      : 'https://apis-sandbox.fedex.com';
  }

  /**
   * Get OAuth token for FedEx API
   * @private
   */
  private async getAuthToken(): Promise<string> {
    try {
      const response = await fetch(`${this.baseUrl}/oauth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: this.config.apiKey || '',
          client_secret: this.config.apiSecret || '',
        }),
      });

      if (!response.ok) {
        throw new Error(`FedEx authentication failed: ${response.statusText}`);
      }

      const data = await response.json();
      return data.access_token;
    } catch (error) {
      throw new Error(`FedEx auth error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get rate quotes from FedEx
   * @param request - Shipment request details
   * @returns Array of rate quotes
   */
  async getRates(request: ShipmentRequest): Promise<RateQuote[]> {
    try {
      const token = await this.getAuthToken();

      const payload = {
        accountNumber: {
          value: this.config.accountNumber,
        },
        requestedShipment: {
          shipper: {
            address: this.formatAddress(request.origin),
          },
          recipient: {
            address: this.formatAddress(request.destination),
          },
          pickupType: 'DROPOFF_AT_FEDEX_LOCATION',
          serviceType: 'FEDEX_GROUND', // Can request multiple services
          rateRequestType: ['LIST', 'ACCOUNT'],
          requestedPackageLineItems: request.packages.map(pkg => ({
            weight: {
              units: 'LB',
              value: pkg.weight,
            },
            dimensions: {
              length: pkg.length,
              width: pkg.width,
              height: pkg.height,
              units: 'IN',
            },
          })),
          shipDateStamp: request.shipDate?.toISOString().split('T')[0] || new Date().toISOString().split('T')[0],
        },
      };

      const response = await fetch(`${this.baseUrl}/rate/v1/rates/quotes`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'X-locale': 'en_US',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`FedEx API error: ${JSON.stringify(errorData)}`);
      }

      const data = await response.json();
      return this.parseRates(data);
    } catch (error) {
      throw new Error(`FedEx getRates error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Format address for FedEx API
   * @private
   */
  private formatAddress(address: Address) {
    return {
      streetLines: [address.street1, address.street2].filter(Boolean),
      city: address.city,
      stateOrProvinceCode: address.state,
      postalCode: address.zipCode,
      countryCode: address.country,
      residential: address.residential || false,
    };
  }

  /**
   * Parse FedEx API response into standard rate quotes
   * @private
   */
  private parseRates(data: any): RateQuote[] {
    const quotes: RateQuote[] = [];

    if (data.output?.rateReplyDetails) {
      for (const rate of data.output.rateReplyDetails) {
        for (const ratedShipment of rate.ratedShipmentDetails || []) {
          quotes.push({
            carrier: 'FedEx',
            service: rate.serviceName || rate.serviceType,
            serviceCode: rate.serviceType,
            price: parseFloat(ratedShipment.totalNetCharge || ratedShipment.totalBaseCharge || 0),
            currency: ratedShipment.currency || 'USD',
            estimatedDays: rate.commit?.transitDays,
            guaranteedDelivery: rate.commit?.dateDetail?.dayFormat
              ? new Date(rate.commit.dateDetail.dayFormat)
              : undefined,
            metadata: {
              rateType: ratedShipment.rateType,
              shipmentRateDetail: ratedShipment.shipmentRateDetail,
            },
          });
        }
      }
    }

    return quotes;
  }

  /**
   * Get available FedEx services
   * @returns Array of service codes
   */
  getAvailableServices(): string[] {
    return [
      'FEDEX_GROUND',
      'FEDEX_2_DAY',
      'FEDEX_2_DAY_AM',
      'FEDEX_EXPRESS_SAVER',
      'STANDARD_OVERNIGHT',
      'PRIORITY_OVERNIGHT',
      'FIRST_OVERNIGHT',
      'FEDEX_INTERNATIONAL_PRIORITY',
      'FEDEX_INTERNATIONAL_ECONOMY',
    ];
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const fedex = new FedExClient({
 *   apiKey: $env.FEDEX_API_KEY,
 *   apiSecret: $env.FEDEX_API_SECRET,
 *   accountNumber: $env.FEDEX_ACCOUNT_NUMBER,
 *   environment: 'production'
 * });
 *
 * const rates = await fedex.getRates({
 *   origin: {
 *     street1: '123 Main St',
 *     city: 'New York',
 *     state: 'NY',
 *     zipCode: '10001',
 *     country: 'US'
 *   },
 *   destination: {
 *     street1: '456 Oak Ave',
 *     city: 'Los Angeles',
 *     state: 'CA',
 *     zipCode: '90001',
 *     country: 'US'
 *   },
 *   packages: [{
 *     weight: 5,
 *     length: 12,
 *     width: 10,
 *     height: 8
 *   }]
 * });
 *
 * return rates;
 */
