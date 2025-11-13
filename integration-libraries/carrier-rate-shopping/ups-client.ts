/**
 * UPS API Client
 * Provides rate shopping functionality for UPS shipping services
 */

import { Address, Package, ShipmentRequest, RateQuote, CarrierConfig } from './types';

export class UPSClient {
  private config: CarrierConfig;
  private baseUrl: string;

  /**
   * Initialize UPS client
   * @param config - UPS API configuration
   */
  constructor(config: CarrierConfig) {
    this.config = config;
    this.baseUrl = config.environment === 'production'
      ? 'https://onlinetools.ups.com/api'
      : 'https://wwwcie.ups.com/api';
  }

  /**
   * Get OAuth token for UPS API
   * @private
   */
  private async getAuthToken(): Promise<string> {
    try {
      const credentials = Buffer.from(
        `${this.config.apiKey}:${this.config.apiSecret}`
      ).toString('base64');

      const response = await fetch(`${this.baseUrl}/security/v1/oauth/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Authorization': `Basic ${credentials}`,
        },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
        }),
      });

      if (!response.ok) {
        throw new Error(`UPS authentication failed: ${response.statusText}`);
      }

      const data = await response.json();
      return data.access_token;
    } catch (error) {
      throw new Error(`UPS auth error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get rate quotes from UPS
   * @param request - Shipment request details
   * @returns Array of rate quotes
   */
  async getRates(request: ShipmentRequest): Promise<RateQuote[]> {
    try {
      const token = await this.getAuthToken();

      const payload = {
        RateRequest: {
          Request: {
            TransactionReference: {
              CustomerContext: 'Rate Shopping',
            },
          },
          Shipment: {
            Shipper: {
              Address: this.formatAddress(request.origin),
              ShipperNumber: this.config.accountNumber,
            },
            ShipTo: {
              Address: this.formatAddress(request.destination),
            },
            ShipFrom: {
              Address: this.formatAddress(request.origin),
            },
            Package: request.packages.map(pkg => ({
              PackagingType: {
                Code: '02', // Customer Supplied Package
              },
              Dimensions: {
                UnitOfMeasurement: {
                  Code: 'IN',
                },
                Length: pkg.length.toString(),
                Width: pkg.width.toString(),
                Height: pkg.height.toString(),
              },
              PackageWeight: {
                UnitOfMeasurement: {
                  Code: 'LBS',
                },
                Weight: pkg.weight.toString(),
              },
            })),
            ShipmentRatingOptions: {
              NegotiatedRatesIndicator: '1',
            },
          },
        },
      };

      const response = await fetch(`${this.baseUrl}/rating/v1/Rate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'transId': `rate-${Date.now()}`,
          'transactionSrc': 'n8n',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(`UPS API error: ${JSON.stringify(errorData)}`);
      }

      const data = await response.json();
      return this.parseRates(data);
    } catch (error) {
      throw new Error(`UPS getRates error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Format address for UPS API
   * @private
   */
  private formatAddress(address: Address) {
    return {
      AddressLine: [address.street1, address.street2].filter(Boolean),
      City: address.city,
      StateProvinceCode: address.state,
      PostalCode: address.zipCode,
      CountryCode: address.country,
      ResidentialAddressIndicator: address.residential ? '1' : undefined,
    };
  }

  /**
   * Parse UPS API response into standard rate quotes
   * @private
   */
  private parseRates(data: any): RateQuote[] {
    const quotes: RateQuote[] = [];

    if (data.RateResponse?.RatedShipment) {
      const ratedShipments = Array.isArray(data.RateResponse.RatedShipment)
        ? data.RateResponse.RatedShipment
        : [data.RateResponse.RatedShipment];

      for (const shipment of ratedShipments) {
        const serviceCode = shipment.Service?.Code;
        const serviceName = this.getServiceName(serviceCode);

        quotes.push({
          carrier: 'UPS',
          service: serviceName,
          serviceCode: serviceCode,
          price: parseFloat(
            shipment.NegotiatedRateCharges?.TotalCharge?.MonetaryValue ||
            shipment.TotalCharges?.MonetaryValue ||
            0
          ),
          currency: shipment.TotalCharges?.CurrencyCode || 'USD',
          estimatedDays: shipment.GuaranteedDelivery?.BusinessDaysInTransit
            ? parseInt(shipment.GuaranteedDelivery.BusinessDaysInTransit)
            : undefined,
          metadata: {
            billingWeight: shipment.BillingWeight,
            ratedPackage: shipment.RatedPackage,
          },
        });
      }
    }

    return quotes;
  }

  /**
   * Get service name from UPS service code
   * @private
   */
  private getServiceName(code: string): string {
    const serviceMap: Record<string, string> = {
      '01': 'UPS Next Day Air',
      '02': 'UPS Second Day Air',
      '03': 'UPS Ground',
      '07': 'UPS Worldwide Express',
      '08': 'UPS Worldwide Expedited',
      '11': 'UPS Standard',
      '12': 'UPS Three-Day Select',
      '13': 'UPS Next Day Air Saver',
      '14': 'UPS Next Day Air Early',
      '54': 'UPS Worldwide Express Plus',
      '59': 'UPS Second Day Air A.M.',
      '65': 'UPS Saver',
    };
    return serviceMap[code] || `UPS Service ${code}`;
  }

  /**
   * Get available UPS services
   * @returns Array of service codes
   */
  getAvailableServices(): string[] {
    return ['01', '02', '03', '07', '08', '11', '12', '13', '14', '54', '59', '65'];
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const ups = new UPSClient({
 *   apiKey: $env.UPS_CLIENT_ID,
 *   apiSecret: $env.UPS_CLIENT_SECRET,
 *   accountNumber: $env.UPS_ACCOUNT_NUMBER,
 *   environment: 'production'
 * });
 *
 * const rates = await ups.getRates({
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
