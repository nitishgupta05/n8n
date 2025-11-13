/**
 * Common types for carrier rate shopping
 */

export interface Address {
  street1: string;
  street2?: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  residential?: boolean;
}

export interface Package {
  weight: number; // in pounds
  length: number; // in inches
  width: number;  // in inches
  height: number; // in inches
  insuredValue?: number;
  signature?: boolean;
}

export interface ShipmentRequest {
  origin: Address;
  destination: Address;
  packages: Package[];
  shipDate?: Date;
}

export interface RateQuote {
  carrier: 'FedEx' | 'UPS' | 'USPS';
  service: string;
  serviceCode: string;
  price: number;
  currency: string;
  estimatedDays?: number;
  guaranteedDelivery?: Date;
  metadata?: Record<string, any>;
}

export interface CarrierConfig {
  accountNumber?: string;
  apiKey?: string;
  apiSecret?: string;
  meterNumber?: string;
  userId?: string;
  password?: string;
  environment?: 'test' | 'production';
}

export interface RateShoppingError {
  carrier: string;
  error: string;
  code?: string;
}
