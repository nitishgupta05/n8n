# Multi-Carrier Rate Shopping Node

This custom n8n node analyzes and compares shipping rates from multiple carriers to help you find the best shipping option based on cost, speed, or custom criteria.

## Features

This node is designed to work downstream from shipping APIs (like EasyPost, ShipStation, or custom carrier integrations) that return multiple rate options. It processes the rate data to help you make intelligent shipping decisions.

### Operations

#### Find Cheapest
Automatically selects the lowest-cost shipping option from all available rates.

**Use Case**: When cost savings is the priority, such as for non-urgent shipments.

#### Find Fastest
Selects the shipping option with the shortest delivery time.

**Use Case**: When speed is critical, such as for expedited or same-day delivery requirements.

#### Compare All
Returns all rates sorted by your chosen criteria with comprehensive comparison metrics.

**Use Case**: When you need to see all options with detailed comparisons to make an informed decision.

#### Filter and Sort
Apply custom filters (price range, delivery time, specific carriers) and sort results.

**Use Case**: When you have specific business rules or customer preferences to apply.

## Configuration

### Input Data Structure

This node expects input data with a rates array. Here's an example structure:

```json
{
  "shipment_id": "shp_123",
  "rates": [
    {
      "id": "rate_1",
      "carrier": "USPS",
      "service": "Priority Mail",
      "rate": "7.50",
      "delivery_days": 2
    },
    {
      "id": "rate_2",
      "carrier": "FedEx",
      "service": "Ground",
      "rate": "12.00",
      "delivery_days": 3
    },
    {
      "id": "rate_3",
      "carrier": "UPS",
      "service": "Next Day Air",
      "rate": "45.00",
      "delivery_days": 1
    }
  ]
}
```

### Parameters

- **Rates Input Field**: The field name containing the rates array (default: "rates")
- **Rate Amount Field**: Field name for the price within each rate (default: "rate")
- **Delivery Days Field**: Field name for delivery time (default: "delivery_days")
- **Carrier Field**: Field name for carrier name (default: "carrier")
- **Service Field**: Field name for service type (default: "service")

### Filters (Filter and Sort operation)

- **Max Price**: Only include rates below this price
- **Max Delivery Days**: Only include rates within this delivery window
- **Carriers**: Comma-separated list of allowed carriers
- **Exclude Carriers**: Comma-separated list of carriers to exclude
- **Service Types**: Filter by service type keywords (Ground, Express, etc.)

### Sorting Options

- **Price (Low to High)**: Sort by cost ascending
- **Price (High to Low)**: Sort by cost descending
- **Delivery Time (Fast to Slow)**: Sort by fastest delivery first
- **Delivery Time (Slow to Fast)**: Sort by slowest delivery first
- **Best Value**: Sort by price-per-day ratio (best value for money)

## Usage Examples

### Example 1: Find Cheapest Rate Workflow

```
EasyPost Node (Create Shipment)
  → Multi-Carrier Rate Shopping (Find Cheapest)
    → EasyPost Node (Buy Label with selected rate)
```

### Example 2: Business Rules Filter

Filter to only ground shipping under $15 from preferred carriers:

```json
{
  "operation": "filterSort",
  "filters": {
    "maxPrice": 15,
    "carriers": "USPS,UPS",
    "serviceTypes": "Ground"
  },
  "sortBy": "price_asc"
}
```

### Example 3: Two-Day Delivery Options

Find all options that deliver within 2 days, sorted by price:

```json
{
  "operation": "filterSort",
  "filters": {
    "maxDeliveryDays": 2
  },
  "sortBy": "price_asc"
}
```

## Output Structure

### Find Cheapest / Find Fastest Output

```json
{
  "selectedRate": {
    "id": "rate_1",
    "carrier": "USPS",
    "service": "Priority Mail",
    "rate": "7.50",
    "delivery_days": 2
  },
  "totalRatesCompared": 15,
  "operation": "cheapest"
}
```

### Compare All / Filter and Sort Output (with metrics)

```json
{
  "rates": [
    {
      "id": "rate_1",
      "carrier": "USPS",
      "service": "Priority Mail",
      "rate": "7.50",
      "delivery_days": 2,
      "_metrics": {
        "savingsVsCheapest": "0.00",
        "savingsPercent": "0%",
        "valueScore": "3.75",
        "extraDaysVsFastest": 1,
        "isCheapest": true,
        "isFastest": false
      }
    },
    {
      "id": "rate_3",
      "carrier": "UPS",
      "service": "Ground",
      "rate": "9.00",
      "delivery_days": 3,
      "_metrics": {
        "savingsVsCheapest": "1.50",
        "savingsPercent": "4.0%",
        "valueScore": "3.00",
        "extraDaysVsFastest": 2,
        "isCheapest": false,
        "isFastest": false
      }
    }
  ],
  "totalRatesCompared": 2,
  "cheapestRate": { ... },
  "fastestRate": { ... },
  "operation": "compareAll",
  "sortedBy": "price_asc"
}
```

## Comparison Metrics Explained

When "Add Comparison Metrics" is enabled, each rate includes:

- **savingsVsCheapest**: Dollar amount more than the cheapest option
- **savingsPercent**: Percentage difference from cheapest to most expensive
- **valueScore**: Price per delivery day (lower is better value)
- **extraDaysVsFastest**: How many extra days vs. the fastest option
- **isCheapest**: Boolean flag for the cheapest rate
- **isFastest**: Boolean flag for the fastest rate

## Common Workflows

### Smart Rate Selection Based on Order Value

```
IF Order Value > $100
  → Find Fastest (premium shipping for high-value orders)
ELSE
  → Find Cheapest (cost-effective for standard orders)
```

### SLA-Based Routing

```
IF Customer SLA = "2-day"
  → Filter (maxDeliveryDays: 2) → Find Cheapest
ELSE IF Customer SLA = "standard"
  → Find Cheapest (no delivery filter)
```

### Carrier Performance Optimization

```
Multi-Carrier Rate Shopping (Compare All)
  → Function Node (apply carrier performance scores)
    → Pick rate with best combined score
```

## Icon

**Icon Description**: A simple icon showing three stacked horizontal bars of different lengths with dollar signs or shipping icons, representing rate comparison. Use colors: blue (#2196F3), green (#4CAF50), and orange (#FF9800) to show different rate tiers. Save as `rateshop.svg`.

## Tips

1. **Always validate rates exist**: Use an IF node before this node to check if rates array is populated
2. **Handle edge cases**: Enable "Continue on Fail" when rates might not always be available
3. **Combine with business logic**: Use Function nodes to apply custom scoring algorithms
4. **Cache popular routes**: Store rate comparisons for frequently shipped routes
5. **A/B test carrier selection**: Track actual delivery performance vs. promised delivery times

## Integration Examples

### With EasyPost
```
EasyPost (Create Shipment)
  → Multi-Carrier Rate Shopping (Find Cheapest)
  → Set Node (extract rate ID)
  → EasyPost (Buy Label)
```

### With ShipStation
```
ShipStation (Get Rates)
  → Multi-Carrier Rate Shopping (Filter and Sort)
  → IF Node (check if rate meets SLA)
  → ShipStation (Generate Label)
```

## Notes

- This is a pure data transformation node - no external API calls
- All operations are performed in-memory for fast execution
- Works with any shipping API that returns multiple rates
- Field names are configurable to work with any data structure
