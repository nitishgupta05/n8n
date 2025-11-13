# Order Routing Node

This custom n8n node provides intelligent order routing to optimize warehouse selection based on multiple factors including cost, speed, capacity, and custom business rules.

## Features

This node helps you automatically route orders to the optimal warehouse or fulfillment center based on configurable strategies and scoring algorithms.

### Operations

#### Route Order
Selects the single best warehouse for an order based on the chosen routing strategy and rules.

**Use Case**: Automated order fulfillment, pick list generation, inventory allocation.

#### Score Warehouses
Returns all eligible warehouses ranked by score with detailed breakdowns.

**Use Case**: Manual review, A/B testing strategies, reporting and analytics.

#### Apply Rules
Filters warehouses based on custom business rules without scoring.

**Use Case**: Pre-filtering before manual selection, compliance requirements.

## Input Data Structure

The node expects warehouse data in this format:

```json
{
  "order": {
    "orderId": "ORD-12345",
    "customerId": "CUST-789",
    "destination": {
      "city": "New York",
      "state": "NY",
      "zip": "10001",
      "country": "US"
    }
  },
  "warehouses": [
    {
      "id": "WH-001",
      "name": "East Coast DC",
      "location": {
        "city": "Newark",
        "state": "NJ",
        "zip": "07102",
        "country": "US",
        "lat": 40.7357,
        "lon": -74.1724
      },
      "capabilities": ["cold_storage", "gift_wrap", "hazmat"],
      "priority": 85,
      "shippingCost": 8.50,
      "processingTime": 2,
      "inventoryCount": 150,
      "capacity": 1000,
      "currentLoad": 650
    },
    {
      "id": "WH-002",
      "name": "West Coast DC",
      "location": {
        "city": "Los Angeles",
        "state": "CA",
        "zip": "90001",
        "country": "US",
        "lat": 34.0522,
        "lon": -118.2437
      },
      "capabilities": ["standard", "gift_wrap"],
      "priority": 75,
      "shippingCost": 15.00,
      "processingTime": 1,
      "inventoryCount": 200,
      "capacity": 800,
      "currentLoad": 400
    }
  ]
}
```

## Routing Strategies

### Lowest Cost
Routes to the warehouse with the lowest fulfillment and shipping costs.

**Best For**: Cost-sensitive products, budget shipping tiers, maximizing margins.

### Fastest Delivery
Routes to the warehouse that can deliver the fastest (considering processing + shipping time).

**Best For**: Premium customers, expedited shipping, perishable goods.

### Nearest Location
Routes to the geographically closest warehouse to the destination.

**Best For**: Reducing shipping zones, minimizing transit time, regional fulfillment.

### Highest Priority
Routes based on warehouse priority scores (useful for preferred fulfillment centers).

**Best For**: Strategic warehouse utilization, new facility ramp-up, seasonal allocation.

### Best Capacity
Routes to the warehouse with the most available capacity.

**Best For**: Load balancing, avoiding bottlenecks, peak season management.

### Weighted Score
Combines multiple factors with configurable weights for balanced decision-making.

**Best For**: Complex fulfillment networks, multi-objective optimization.

### Round Robin
Distributes orders evenly across warehouses.

**Best For**: Simple load distribution, testing new facilities.

## Scoring Weights (Weighted Score Strategy)

Configure the importance of each factor:

- **Cost Weight** (0-100): Importance of shipping and fulfillment costs
- **Speed Weight** (0-100): Importance of delivery speed
- **Distance Weight** (0-100): Importance of geographic proximity
- **Capacity Weight** (0-100): Importance of available warehouse capacity
- **Priority Weight** (0-100): Importance of warehouse priority scores

**Example**: For premium customers, set Speed Weight = 50, Cost Weight = 10

## Routing Rules

Apply business rules to filter warehouses:

- **Required Capabilities**: Only use warehouses with specific capabilities (e.g., cold storage)
- **Excluded Warehouses**: Never route to certain warehouses
- **Preferred Warehouses**: Give preference to specific warehouses
- **Max Distance**: Only consider warehouses within X miles
- **Min Capacity Percentage**: Only use warehouses with at least X% capacity available
- **Max Processing Time**: Only use warehouses that can process within X hours
- **Same State Only**: Restrict to warehouses in the same state as destination
- **Same Country Only**: Restrict to warehouses in the same country

## Usage Examples

### Example 1: Route Order with Weighted Scoring

```json
{
  "operation": "routeOrder",
  "warehousesField": "warehouses",
  "routingStrategy": "weightedScore",
  "scoringWeights": {
    "costWeight": 30,
    "speedWeight": 25,
    "distanceWeight": 20,
    "capacityWeight": 15,
    "priorityWeight": 10
  },
  "routingRules": {
    "minCapacityPercent": 20
  }
}
```

**Output:**
```json
{
  "selectedWarehouse": {
    "id": "WH-001",
    "name": "East Coast DC",
    "location": { ... },
    "score": 87.5,
    "rank": 1,
    "scores": {
      "cost": 95.2,
      "speed": 88.0,
      "capacity": 70.0,
      "priority": 85.0
    },
    "reasons": [
      "High priority warehouse",
      "High available capacity"
    ]
  },
  "strategy": "weightedScore",
  "totalWarehousesConsidered": 3,
  "eligibleWarehouses": 2,
  "alternativeWarehouses": [
    {
      "warehouseId": "WH-002",
      "warehouseName": "West Coast DC",
      "score": 72.3,
      "rank": 2
    }
  ]
}
```

### Example 2: Filter for Special Requirements

```json
{
  "operation": "applyRules",
  "warehousesField": "warehouses",
  "customRules": [
    {
      "type": "capability",
      "value": "cold_storage",
      "required": true
    },
    {
      "type": "maxCost",
      "value": 10.00
    }
  ]
}
```

**Output:**
```json
{
  "warehouses": [
    {
      "id": "WH-001",
      "name": "East Coast DC",
      "capabilities": ["cold_storage", "gift_wrap", "hazmat"],
      "shippingCost": 8.50
    }
  ],
  "totalWarehouses": 5,
  "qualifiedWarehouses": 1,
  "rulesApplied": 2
}
```

### Example 3: Score All Warehouses for Analysis

```json
{
  "operation": "scoreWarehouses",
  "warehousesField": "warehouses",
  "routingStrategy": "lowestCost",
  "routingRules": {
    "sameCountryOnly": true
  }
}
```

**Output:**
```json
{
  "scoredWarehouses": [
    {
      "id": "WH-001",
      "name": "East Coast DC",
      "score": 95.2,
      "rank": 1,
      "scores": {
        "cost": 95.2,
        "speed": 88.0,
        "capacity": 70.0,
        "priority": 85.0
      },
      "reasons": ["High priority warehouse"]
    },
    {
      "id": "WH-002",
      "name": "West Coast DC",
      "score": 72.3,
      "rank": 2,
      "scores": {
        "cost": 72.3,
        "speed": 95.0,
        "capacity": 90.0,
        "priority": 75.0
      },
      "reasons": ["High available capacity"]
    }
  ],
  "strategy": "lowestCost",
  "totalWarehouses": 2,
  "eligibleWarehouses": 2,
  "topWarehouse": { ... }
}
```

### Example 4: Route Based on Customer Tier

```
IF Node (Check Customer Tier)
  → IF Premium Customer
      → Order Routing (Strategy: Fastest Delivery)
  → ELSE IF Standard Customer
      → Order Routing (Strategy: Weighted Score - balanced)
  → ELSE
      → Order Routing (Strategy: Lowest Cost)
```

## Common Workflows

### Complete Order Fulfillment Flow

```
New Order Trigger
  → Get Order Details
  → Get Warehouse Inventory
  → Inventory Allocation (Check Availability)
  → Order Routing (Route Order - Weighted Score)
  → Multi-Carrier Rate Shopping (Find Cheapest)
  → Create Shipment
  → Reserve Inventory
  → Generate Pick List
```

### Zone-Based Routing

```
New Order
  → Extract Destination Zip Code
  → Get Warehouses in Shipping Zone
  → Order Routing (Apply Rules - Same Region)
  → Route to Nearest Warehouse
```

### Capacity-Based Load Balancing

```
Batch Orders (Every Hour)
  → Get Current Warehouse Loads
  → Order Routing (Strategy: Best Capacity)
  → Distribute Orders
  → Update Warehouse Load Metrics
```

### Special Handling Requirements

```
New Order
  → Check Product Requirements
  → IF Requires Cold Storage
      → Order Routing (Required Capabilities: cold_storage)
  → IF Hazmat
      → Order Routing (Required Capabilities: hazmat)
  → ELSE
      → Order Routing (Strategy: Lowest Cost)
```

## Advanced Configurations

### Dynamic Weights Based on Order Value

```javascript
// In Function node before Order Routing
const orderValue = $input.item.json.order.totalValue;

if (orderValue > 500) {
  // High-value orders: prioritize speed
  return {
    scoringWeights: {
      speedWeight: 50,
      costWeight: 10,
      distanceWeight: 20,
      capacityWeight: 10,
      priorityWeight: 10
    }
  };
} else {
  // Standard orders: balance cost and speed
  return {
    scoringWeights: {
      costWeight: 40,
      speedWeight: 20,
      distanceWeight: 15,
      capacityWeight: 15,
      priorityWeight: 10
    }
  };
}
```

### Time-Based Routing

```javascript
// Route differently based on time of day
const hour = new Date().getHours();

if (hour >= 9 && hour < 17) {
  // Business hours: optimize for same-day processing
  return {
    routingRules: {
      maxProcessingTime: 4,
      preferredWarehouses: "WH-FAST"
    }
  };
} else {
  // After hours: queue for next day, optimize cost
  return {
    routingStrategy: "lowestCost"
  };
}
```

## Scoring Algorithm Details

The scoring system normalizes each factor to a 0-100 scale:

1. **Cost Score**: `100 - ((warehouse_cost - min_cost) / (max_cost - min_cost) * 100)`
2. **Speed Score**: `100 - ((warehouse_time - min_time) / (max_time - min_time) * 100)`
3. **Capacity Score**: `(available_capacity / total_capacity) * 100`
4. **Priority Score**: Direct from warehouse priority field (0-100)
5. **Preferred Bonus**: +100 if warehouse is in preferred list

**Final Score**: Sum of (each score * its weight) / 100

## Integration Points

### Upstream Systems
- **OMS (Order Management)**: Receive orders to route
- **WMS (Warehouse Management)**: Get real-time capacity and inventory
- **TMS (Transportation Management)**: Get shipping costs and transit times

### Downstream Actions
- **Inventory Reservation**: Reserve stock at selected warehouse
- **Shipment Creation**: Create shipment with selected warehouse as origin
- **Pick List Generation**: Generate picking instructions
- **Carrier Selection**: Choose optimal carrier for the warehouse-destination pair

## Icon

**Icon Description**: A network diagram with nodes (warehouses) and arrows converging to a central point (order), with a highlighted optimal path. Use colors: blue (#2196F3) for warehouses, green (#4CAF50) for the selected route, and gray (#9E9E9E) for alternative routes. Save as `routing.svg`.

## Best Practices

### 1. Regularly Update Warehouse Metrics
```
Cron (Every 15 minutes)
  → Get Current Warehouse Loads from WMS
  → Update Warehouse Capacity Database
  → Cache for Order Routing
```

### 2. Test Strategies with Historical Data
```
Historical Orders
  → Split Test Node
  → Route A: Lowest Cost
  → Route B: Weighted Score
  → Compare actual shipping costs and delivery times
```

### 3. Monitor Routing Decisions
```
After Order Routing
  → Log Decision to Database
  → Track: warehouse used, score, alternatives
  → Analyze: utilization patterns, cost savings
```

### 4. Implement Fallback Logic
```
Order Routing (Primary Strategy)
  → IF No eligible warehouses
      → Order Routing (Relaxed Rules)
  → IF Still no match
      → Manual Review Queue
```

### 5. Consider Geographic Zones
```
Define shipping zones in warehouse data:
{
  "zones": ["northeast", "mid-atlantic"],
  "zoneRates": {
    "northeast": 5.00,
    "mid-atlantic": 7.00,
    "west": 15.00
  }
}
```

## Performance Tips

1. **Cache warehouse data**: Don't query WMS for every order
2. **Batch routing**: Process multiple orders in single execution
3. **Pre-filter warehouses**: Remove obviously ineligible warehouses early
4. **Use simpler strategies for high-volume**: Nearest or Priority for speed
5. **Async logging**: Don't block order processing for analytics

## Troubleshooting

### No Eligible Warehouses
**Cause**: Rules are too restrictive
**Solution**: Check requiredCapabilities, minCapacity, and excluded warehouses

### Same Warehouse Always Selected
**Cause**: One warehouse scores much higher than others
**Solution**: Review weights, add more granular scoring factors, check warehouse data quality

### Unexpected Routing
**Cause**: Incorrect weights or missing data
**Solution**: Use scoreWarehouses operation to inspect all scores and reasons

## Notes

- This is a decision/scoring node - it doesn't update any systems
- Always follow routing decision with inventory reservation
- Test strategies with actual order data before production use
- Consider peak/off-peak capacity in scoring
- Update warehouse metadata regularly for accurate decisions
- Use with Inventory Allocation node for complete fulfillment automation
