# ShipStation Node

This custom n8n node provides integration with ShipStation's 3PL API for managing orders, shipments, and stores.

## Features

### Resources
- **Orders**: Create, retrieve, update, and delete orders
- **Shipments**: Create shipments, get rates, generate labels, track packages
- **Stores**: Retrieve store information

### Operations

#### Shipment Operations
- **Create Shipment**: Create a new shipment with carrier and package details
- **Get Rates**: Compare shipping rates across different carriers and services
- **Generate Label**: Generate a shipping label for a shipment
- **Track Package**: Track a package using carrier code and tracking number

#### Order Operations
- **Create Order**: Create a new order in ShipStation
- **Get Order**: Retrieve a specific order by ID
- **Get Many Orders**: Retrieve multiple orders with pagination
- **Update Order**: Update an existing order
- **Delete Order**: Delete an order

#### Store Operations
- **Get Store**: Retrieve a specific store by ID
- **Get Many Stores**: Retrieve all stores

## Credentials

To use this node, you need to configure ShipStation API credentials:

1. **API Key**: Your ShipStation API Key
2. **API Secret**: Your ShipStation API Secret

You can obtain these credentials from your ShipStation account settings.

## Usage Examples

### Example 1: Create a Shipment and Get Rates

```json
{
  "resource": "shipment",
  "operation": "getRates",
  "carrierCode": "fedex",
  "packageCode": "package",
  "shipFrom": {
    "name": "Company Warehouse",
    "street1": "123 Main St",
    "city": "Los Angeles",
    "state": "CA",
    "postalCode": "90001",
    "country": "US"
  },
  "shipTo": {
    "name": "John Doe",
    "street1": "456 Oak Ave",
    "city": "New York",
    "state": "NY",
    "postalCode": "10001",
    "country": "US"
  },
  "weight": {
    "value": 16,
    "units": "ounces"
  },
  "dimensions": {
    "length": 10,
    "width": 8,
    "height": 6,
    "units": "inches"
  }
}
```

### Example 2: Generate Shipping Label

```json
{
  "resource": "shipment",
  "operation": "generateLabel",
  "carrierCode": "usps",
  "serviceCode": "usps_priority_mail",
  "packageCode": "package",
  "shipFrom": { ... },
  "shipTo": { ... },
  "weight": { ... },
  "dimensions": { ... }
}
```

### Example 3: Create an Order

```json
{
  "resource": "order",
  "operation": "create",
  "orderNumber": "ORDER-12345",
  "orderDate": "2025-01-15T10:00:00Z",
  "orderStatus": "awaiting_shipment",
  "customerEmail": "customer@example.com",
  "additionalFields": {
    "items": [
      {
        "lineItemKey": "item1",
        "sku": "PROD-001",
        "name": "Product Name",
        "quantity": 2,
        "unitPrice": 19.99
      }
    ],
    "shipTo": {
      "name": "Jane Smith",
      "street1": "789 Elm St",
      "city": "Chicago",
      "state": "IL",
      "postalCode": "60601",
      "country": "US"
    }
  }
}
```

### Example 4: Track a Package

```json
{
  "resource": "shipment",
  "operation": "track",
  "trackCarrierCode": "fedex",
  "trackingNumber": "1234567890"
}
```

## Icon

**Icon Description**: The ShipStation logo features a blue and white color scheme with a stylized ship or shipping box icon. The icon should be an SVG file named `shipstation.svg` placed in the node directory. You can download the official ShipStation logo from their brand assets or create a simple shipping box icon in blue (#0066CC).

## API Documentation

For more information about the ShipStation API, visit:
https://www.shipstation.com/docs/api/

## Notes

- All dates should be in ISO 8601 format
- Carrier codes include: `fedex`, `ups`, `usps`, `stamps_com`, `dhl_express`, etc.
- Weight units can be: `pounds`, `ounces`, `grams`, `kilograms`
- Dimension units can be: `inches`, `centimeters`
