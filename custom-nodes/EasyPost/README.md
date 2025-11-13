# EasyPost Node

This custom n8n node provides integration with EasyPost's multi-carrier shipping platform for rate shopping, label creation, address validation, and package tracking.

## Features

### Resources
- **Shipments**: Create shipments, get rates, buy labels
- **Trackers**: Track packages across multiple carriers
- **Addresses**: Validate and standardize addresses

### Operations

#### Shipment Operations
- **Create Shipment**: Create a shipment object and automatically retrieve rates from all carriers
- **Buy Label**: Purchase a shipping label using a specific rate
- **Get Shipment**: Retrieve shipment details by ID
- **Get Rates**: Refresh rates for an existing shipment

#### Tracker Operations
- **Create Tracker**: Start tracking a package using tracking code and carrier
- **Get Tracker**: Retrieve tracking information by tracker ID
- **Get Many Trackers**: List all trackers in your account

#### Address Operations
- **Validate Address**: Validate and standardize an address using USPS verification
- **Create Address**: Create an address object for later use
- **Get Address**: Retrieve an address by ID

## Credentials

To use this node, you need to configure EasyPost API credentials:

1. **API Key**: Your EasyPost API Key (test or production)
2. **Environment**: Select test or production mode

You can obtain API keys from your EasyPost dashboard at https://www.easypost.com/account/api-keys

## Usage Examples

### Example 1: Create Shipment and Get Rates

```json
{
  "resource": "shipment",
  "operation": "create",
  "fromAddress": {
    "name": "EasyPost",
    "street1": "118 2nd Street",
    "city": "San Francisco",
    "state": "CA",
    "zip": "94105",
    "country": "US",
    "phone": "415-123-4567"
  },
  "toAddress": {
    "name": "Dr. Steve Brule",
    "street1": "179 N Harbor Dr",
    "city": "Redondo Beach",
    "state": "CA",
    "zip": "90277",
    "country": "US",
    "phone": "310-808-5243"
  },
  "parcel": {
    "length": 10,
    "width": 8,
    "height": 4,
    "weight": 16
  }
}
```

This will return a shipment object with rates from all available carriers.

### Example 2: Buy a Shipping Label

```json
{
  "resource": "shipment",
  "operation": "buy",
  "shipmentId": "shp_xxxxxxxxxxxx",
  "rateId": "rate_xxxxxxxxxxxx"
}
```

Select the cheapest or fastest rate from the previous step and buy it.

### Example 3: Validate an Address

```json
{
  "resource": "address",
  "operation": "validate",
  "address": {
    "street1": "118 2nd Street",
    "street2": "4th Floor",
    "city": "San Francisco",
    "state": "CA",
    "zip": "94105",
    "country": "US"
  }
}
```

Returns a validated and standardized address with verification details.

### Example 4: Track a Package

```json
{
  "resource": "tracker",
  "operation": "create",
  "trackingCode": "9400100000000000000000",
  "carrier": "USPS"
}
```

Creates a tracker and returns tracking events and current status.

## Rate Shopping Workflow

Here's a typical workflow for comparing rates and buying the best label:

1. **Create Shipment** - Get rates from all carriers
2. **Filter/Sort Rates** - Use n8n's data transformation to find the cheapest or fastest rate
3. **Buy Label** - Purchase the selected rate
4. **Create Tracker** - Start tracking the shipment

## Icon

**Icon Description**: The EasyPost logo features a green and white color scheme with a simplified envelope or package icon. The icon should be an SVG file named `easypost.svg`. You can download the official EasyPost logo from their brand guidelines or create a simple green (#00C853) envelope icon.

## API Documentation

For more information about the EasyPost API, visit:
https://www.easypost.com/docs/api

## Supported Carriers

EasyPost supports 100+ carriers including:
- USPS
- UPS
- FedEx
- DHL Express
- Canada Post
- And many more regional carriers

## Notes

- **Test Mode**: Use test API keys for development and testing
- **Production Mode**: Switch to production keys when going live
- **Webhooks**: EasyPost supports webhooks for tracking updates (can be configured separately)
- **Rate Accuracy**: Rates are real-time from carriers and include EasyPost's discounted rates
- **Address Validation**: USPS address verification is free and highly recommended
- **International Shipping**: Requires customs information in the shipment creation
