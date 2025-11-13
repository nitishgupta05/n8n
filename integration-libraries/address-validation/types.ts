/**
 * Common types for address validation
 */

export interface AddressInput {
  street1: string;
  street2?: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
}

export interface ValidatedAddress {
  street1: string;
  street2?: string;
  city: string;
  state: string;
  zipCode: string;
  zipPlus4?: string;
  country: string;
  coordinates?: {
    latitude: number;
    longitude: number;
  };
  metadata?: {
    deliveryPoint?: string;
    carrierRoute?: string;
    county?: string;
    timezone?: string;
  };
}

export interface AddressValidationResult {
  valid: boolean;
  originalAddress: AddressInput;
  validatedAddress?: ValidatedAddress;
  suggestions?: ValidatedAddress[];
  errors: ValidationError[];
  warnings: ValidationWarning[];
  provider: string;
  confidence?: number; // 0-100
}

export interface ValidationError {
  code: string;
  message: string;
  field?: string;
}

export interface ValidationWarning {
  code: string;
  message: string;
  field?: string;
}

export interface GeocodingResult {
  address: ValidatedAddress;
  coordinates: {
    latitude: number;
    longitude: number;
  };
  accuracy: 'rooftop' | 'range' | 'geometric' | 'approximate';
  provider: string;
  placeId?: string;
  formattedAddress?: string;
}

export interface AddressValidationConfig {
  apiKey: string;
  environment?: 'test' | 'production';
  timeout?: number;
}

export type AddressProvider = 'smartystreets' | 'google' | 'usps';
