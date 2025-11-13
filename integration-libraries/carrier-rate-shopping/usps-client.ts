/**
 * USPS API Client
 * Provides rate shopping functionality for USPS shipping services
 */

import { Address, Package, ShipmentRequest, RateQuote, CarrierConfig } from './types';

export class USPSClient {
  private config: CarrierConfig;
  private baseUrl: string;

  /**
   * Initialize USPS client
   * @param config - USPS API configuration
   */
  constructor(config: CarrierConfig) {
    this.config = config;
    this.baseUrl = config.environment === 'production'
      ? 'https://secure.shippingapis.com/ShippingAPI.dll'
      : 'https://secure.shippingapis.com/ShippingAPI.dll'; // USPS uses same endpoint for test
  }

  /**
   * Get rate quotes from USPS
   * @param request - Shipment request details
   * @returns Array of rate quotes
   */
  async getRates(request: ShipmentRequest): Promise<RateQuote[]> {
    try {
      // USPS Domestic rates
      if (request.destination.country === 'US') {
        return await this.getDomesticRates(request);
      } else {
        return await this.getInternationalRates(request);
      }
    } catch (error) {
      throw new Error(`USPS getRates error: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  /**
   * Get domestic USPS rates
   * @private
   */
  private async getDomesticRates(request: ShipmentRequest): Promise<RateQuote[]> {
    const quotes: RateQuote[] = [];

    for (let i = 0; i < request.packages.length; i++) {
      const pkg = request.packages[i];

      const xml = this.buildDomesticRateXML(request, pkg, i);
      const params = new URLSearchParams({
        API: 'RateV4',
        XML: xml,
      });

      const response = await fetch(`${this.baseUrl}?${params.toString()}`);

      if (!response.ok) {
        throw new Error(`USPS API error: ${response.statusText}`);
      }

      const xmlText = await response.text();
      const parsedRates = this.parseDomesticRatesXML(xmlText);
      quotes.push(...parsedRates);
    }

    return quotes;
  }

  /**
   * Get international USPS rates
   * @private
   */
  private async getInternationalRates(request: ShipmentRequest): Promise<RateQuote[]> {
    const quotes: RateQuote[] = [];

    for (let i = 0; i < request.packages.length; i++) {
      const pkg = request.packages[i];

      const xml = this.buildInternationalRateXML(request, pkg, i);
      const params = new URLSearchParams({
        API: 'IntlRateV2',
        XML: xml,
      });

      const response = await fetch(`${this.baseUrl}?${params.toString()}`);

      if (!response.ok) {
        throw new Error(`USPS API error: ${response.statusText}`);
      }

      const xmlText = await response.text();
      const parsedRates = this.parseInternationalRatesXML(xmlText);
      quotes.push(...parsedRates);
    }

    return quotes;
  }

  /**
   * Build XML for domestic rate request
   * @private
   */
  private buildDomesticRateXML(request: ShipmentRequest, pkg: Package, index: number): string {
    return `
      <RateV4Request USERID="${this.config.userId}">
        <Revision>2</Revision>
        <Package ID="${index}">
          <Service>ALL</Service>
          <ZipOrigination>${request.origin.zipCode}</ZipOrigination>
          <ZipDestination>${request.destination.zipCode}</ZipDestination>
          <Pounds>${Math.floor(pkg.weight)}</Pounds>
          <Ounces>${Math.round((pkg.weight % 1) * 16)}</Ounces>
          <Container>VARIABLE</Container>
          <Width>${pkg.width}</Width>
          <Length>${pkg.length}</Length>
          <Height>${pkg.height}</Height>
          <Girth>${2 * (pkg.width + pkg.height)}</Girth>
          <Machinable>true</Machinable>
        </Package>
      </RateV4Request>
    `.trim();
  }

  /**
   * Build XML for international rate request
   * @private
   */
  private buildInternationalRateXML(request: ShipmentRequest, pkg: Package, index: number): string {
    return `
      <IntlRateV2Request USERID="${this.config.userId}">
        <Revision>2</Revision>
        <Package ID="${index}">
          <Pounds>${Math.floor(pkg.weight)}</Pounds>
          <Ounces>${Math.round((pkg.weight % 1) * 16)}</Ounces>
          <MailType>Package</MailType>
          <GXG>
            <POBoxFlag>N</POBoxFlag>
            <GiftFlag>N</GiftFlag>
          </GXG>
          <ValueOfContents>${pkg.insuredValue || 0}</ValueOfContents>
          <Country>${request.destination.country}</Country>
          <Container>RECTANGULAR</Container>
          <Width>${pkg.width}</Width>
          <Length>${pkg.length}</Length>
          <Height>${pkg.height}</Height>
          <Girth>${2 * (pkg.width + pkg.height)}</Girth>
          <OriginZip>${request.origin.zipCode}</OriginZip>
          <CommercialFlag>Y</CommercialFlag>
        </Package>
      </IntlRateV2Request>
    `.trim();
  }

  /**
   * Parse domestic rates XML response
   * @private
   */
  private parseDomesticRatesXML(xml: string): RateQuote[] {
    const quotes: RateQuote[] = [];

    // Simple XML parsing (in production, use a proper XML parser)
    const postageRegex = /<Postage[^>]*>(.*?)<\/Postage>/gs;
    const matches = xml.matchAll(postageRegex);

    for (const match of matches) {
      const postage = match[1];
      const mailService = this.extractXMLValue(postage, 'MailService');
      const rate = this.extractXMLValue(postage, 'Rate');
      const classId = this.extractXMLValue(postage, 'CLASSID');

      if (mailService && rate) {
        quotes.push({
          carrier: 'USPS',
          service: mailService,
          serviceCode: classId || mailService,
          price: parseFloat(rate),
          currency: 'USD',
          metadata: {
            commitment: this.extractXMLValue(postage, 'CommitmentName'),
          },
        });
      }
    }

    return quotes;
  }

  /**
   * Parse international rates XML response
   * @private
   */
  private parseInternationalRatesXML(xml: string): RateQuote[] {
    const quotes: RateQuote[] = [];

    const serviceRegex = /<Service[^>]*>(.*?)<\/Service>/gs;
    const matches = xml.matchAll(serviceRegex);

    for (const match of matches) {
      const service = match[1];
      const serviceName = this.extractXMLValue(service, 'SvcDescription');
      const rate = this.extractXMLValue(service, 'Postage');
      const serviceId = this.extractXMLValue(service, 'ID');

      if (serviceName && rate) {
        quotes.push({
          carrier: 'USPS',
          service: serviceName,
          serviceCode: serviceId || serviceName,
          price: parseFloat(rate),
          currency: 'USD',
          metadata: {
            svcCommitments: this.extractXMLValue(service, 'SvcCommitments'),
          },
        });
      }
    }

    return quotes;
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
   * Get available USPS services
   * @returns Array of service names
   */
  getAvailableServices(): string[] {
    return [
      'Priority Mail',
      'Priority Mail Express',
      'First-Class Mail',
      'First-Class Package Service',
      'Parcel Select Ground',
      'Media Mail',
      'Priority Mail International',
      'Priority Mail Express International',
      'First-Class Package International Service',
    ];
  }
}

/**
 * Example usage in n8n Function node:
 *
 * const usps = new USPSClient({
 *   userId: $env.USPS_USER_ID,
 *   environment: 'production'
 * });
 *
 * const rates = await usps.getRates({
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
