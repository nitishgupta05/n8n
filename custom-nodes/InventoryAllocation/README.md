# Inventory Allocation Node

This custom n8n node provides intelligent inventory allocation across multiple warehouses with ATP (Available to Promise) calculation, multi-warehouse splitting, and rule-based allocation strategies.

## Features

This node helps you optimize inventory fulfillment by intelligently allocating orders across multiple warehouse locations based on various strategies and business rules.

### Operations

#### Calculate ATP (Available to Promise)
Calculates how much inventory is actually available to sell, considering:
- On-hand inventory
- Reserved/committed inventory
- Incoming/expected inventory
- Safety stock levels

**Use Case**: Real-time inventory availability for order promising and website stock displays.

#### Check Availability
Quickly checks if sufficient inventory exists to fulfill an order across all warehouses.

**Use Case**: Pre-order validation before accepting customer orders.

#### Allocate Order
Allocates a specific quantity across warehouses using intelligent allocation strategies.

**Use Case**: Order fulfillment, pick list generation, inventory reservation.

#### Multi-Warehouse Split
Optimally splits an order across multiple warehouses when no single location has sufficient stock.

**Use Case**: Large orders, distributed inventory, split shipments.

## Input Data Structure

The node expects inventory data in this format:

```json
{
  "orderId": "ORD-123",
  "inventory": [
    {
      "warehouseId": "WH-001",
      "warehouseName": "California DC",
      "location": "Los Angeles, CA",
      "availableQuantity": 150,
      "reservedQuantity": 20,
      "incomingQuantity": 50,
      "safetyStock": 10
    },
    {
      "warehouseId": "WH-002",
      "warehouseName": "Texas DC",
      "location": "Dallas, TX",
      "availableQuantity": 75,
      "reservedQuantity": 5,
      "incomingQuantity": 0,
      "safetyStock": 5
    },
    {
      "warehouseId": "WH-003",
      "warehouseName": "New York DC",
      "location": "Newark, NJ",
      "availableQuantity": 200,
      "reservedQuantity": 30,
      "incomingQuantity": 100,
      "safetyStock": 15
    }
  ]
}
```

## Allocation Strategies

### FIFO (First In First Out)
Allocates from oldest inventory first. Useful for perishable goods or time-sensitive products.

### Nearest Warehouse
Allocates from the geographically closest warehouse to the destination. Minimizes shipping time and cost.

### Largest Stock First
Allocates from the warehouse with the most available inventory. Good for consolidating shipments.

### Balanced
Distributes the order evenly across warehouses. Helps maintain balanced inventory levels.

### Priority Order
Uses a warehouse priority field to determine allocation order. Good for tiered warehouse systems.

### Cost Optimized
Minimizes total fulfillment cost considering shipping and handling costs.

## Allocation Rules

Configure business rules to control allocation behavior:

- **Respect Safety Stock**: Reserve safety stock levels and don't allocate from them
- **Allow Backorders**: Whether to allow allocation beyond available quantity
- **Max Warehouses Per Order**: Limit order splitting to reduce complexity
- **Min Allocation Quantity**: Don't allocate less than this amount from a warehouse
- **Preferred Warehouses**: Prioritize certain warehouses
- **Excluded Warehouses**: Exclude specific warehouses from allocation
- **Include Incoming Inventory**: Count incoming inventory in ATP calculation

## ATP Calculation Methods

### Basic
```
ATP = On Hand - Reserved
```

### With Safety Stock
```
ATP = On Hand - Reserved - Safety Stock
```

### With Incoming
```
ATP = On Hand + Incoming - Reserved
```

### Full
```
ATP = On Hand + Incoming - Reserved - Safety Stock
```

## Usage Examples

### Example 1: Check if Order Can Be Fulfilled

```json
{
  "operation": "checkAvailability",
  "inventoryField": "inventory",
  "requestedQuantity": 100
}
```

**Output:**
```json
{
  "requestedQuantity": 100,
  "totalAvailable": 350,
  "isAvailable": true,
  "shortfall": 0,
  "canFulfill": true,
  "warehousesChecked": 3
}
```

### Example 2: Allocate Order with Rules

```json
{
  "operation": "allocateOrder",
  "inventoryField": "inventory",
  "requestedQuantity": 100,
  "allocationStrategy": "largestFirst",
  "allocationRules": {
    "respectSafetyStock": true,
    "maxWarehouses": 2,
    "minAllocationQty": 10,
    "excludedWarehouses": "WH-002"
  }
}
```

**Output:**
```json
{
  "allocations": [
    {
      "warehouseId": "WH-003",
      "warehouseName": "New York DC",
      "allocatedQuantity": 100,
      "availableQuantity": 155,
      "remainingQuantity": 55
    }
  ],
  "requestedQuantity": 100,
  "totalAllocated": 100,
  "remainingUnallocated": 0,
  "fullyAllocated": true,
  "warehousesUsed": 1,
  "strategy": "largestFirst"
}
```

### Example 3: Calculate ATP for All Warehouses

```json
{
  "operation": "calculateATP",
  "inventoryField": "inventory",
  "atpMethod": "full"
}
```

**Output:**
```json
{
  "inventory": [
    {
      "warehouseId": "WH-001",
      "warehouseName": "California DC",
      "availableQuantity": 150,
      "reservedQuantity": 20,
      "incomingQuantity": 50,
      "safetyStock": 10,
      "atp": 170,
      "calculationMethod": "full"
    },
    {
      "warehouseId": "WH-002",
      "warehouseName": "Texas DC",
      "availableQuantity": 75,
      "reservedQuantity": 5,
      "incomingQuantity": 0,
      "safetyStock": 5,
      "atp": 65,
      "calculationMethod": "full"
    },
    {
      "warehouseId": "WH-003",
      "warehouseName": "New York DC",
      "availableQuantity": 200,
      "reservedQuantity": 30,
      "incomingQuantity": 100,
      "safetyStock": 15,
      "atp": 255,
      "calculationMethod": "full"
    }
  ],
  "totalATP": 490,
  "totalWarehouses": 3,
  "warehousesWithStock": 3
}
```

### Example 4: Multi-Warehouse Split for Large Order

```json
{
  "operation": "multiWarehouseSplit",
  "inventoryField": "inventory",
  "requestedQuantity": 300,
  "allocationStrategy": "balanced",
  "allocationRules": {
    "respectSafetyStock": true,
    "maxWarehouses": 3
  }
}
```

**Output:**
```json
{
  "allocations": [
    {
      "warehouseId": "WH-001",
      "warehouseName": "California DC",
      "allocatedQuantity": 100,
      "availableQuantity": 120,
      "remainingQuantity": 20
    },
    {
      "warehouseId": "WH-002",
      "warehouseName": "Texas DC",
      "allocatedQuantity": 65,
      "availableQuantity": 65,
      "remainingQuantity": 0
    },
    {
      "warehouseId": "WH-003",
      "warehouseName": "New York DC",
      "allocatedQuantity": 135,
      "availableQuantity": 155,
      "remainingQuantity": 20
    }
  ],
  "requestedQuantity": 300,
  "totalAllocated": 300,
  "remainingUnallocated": 0,
  "fullyAllocated": true,
  "warehousesUsed": 3,
  "strategy": "balanced"
}
```

## Common Workflows

### Order Processing with Inventory Check

```
Shopify Trigger (New Order)
  → Get Inventory from Database
  → Inventory Allocation (Check Availability)
  → IF Available
      → Inventory Allocation (Allocate Order)
      → Create Pick Lists
      → Reserve Inventory in Database
  → ELSE
      → Send Backorder Notification
```

### Smart Fulfillment Routing

```
New Order
  → Get Customer Location
  → Get All Warehouse Inventory
  → Inventory Allocation (Nearest Warehouse)
  → IF Single Warehouse Can Fulfill
      → Create Shipment from Single Warehouse
  → ELSE
      → Inventory Allocation (Multi-Warehouse Split)
      → Create Multiple Shipments
```

### ATP Display for E-commerce

```
Product View Request
  → Get Inventory from All Warehouses
  → Inventory Allocation (Calculate ATP)
  → Display "X Available" on Product Page
```

### Inventory Rebalancing

```
Daily Cron
  → Get All Product Inventory
  → Inventory Allocation (Calculate ATP)
  → Identify Low Stock Warehouses
  → Create Transfer Orders
```

## Best Practices

### 1. Safety Stock Management
Always set appropriate safety stock levels to prevent stockouts:
```json
{
  "respectSafetyStock": true,
  "safetyStock": 10  // Keep 10 units as buffer
}
```

### 2. Limit Warehouse Splits
Minimize shipping complexity by limiting splits:
```json
{
  "maxWarehouses": 2,  // Don't split into more than 2 shipments
  "minAllocationQty": 10  // Don't ship less than 10 units from a warehouse
}
```

### 3. Preferred Warehouse Strategy
Use preferred warehouses for faster fulfillment:
```json
{
  "preferredWarehouses": "WH-PRIME",  // Try prime warehouse first
  "allocationStrategy": "largestFirst"
}
```

### 4. Include Incoming for Pre-orders
For pre-orders, include incoming inventory:
```json
{
  "atpMethod": "withIncoming",
  "includeIncoming": true
}
```

## Integration with WMS/OMS

This node is designed to work with:
- **Warehouse Management Systems (WMS)**: Get real-time inventory data
- **Order Management Systems (OMS)**: Feed allocation decisions back
- **E-commerce Platforms**: Display ATP on product pages
- **ERP Systems**: Sync inventory levels and reservations

## Icon

**Icon Description**: A warehouse building with stacked boxes and a network/routing icon overlay. Use colors: blue (#2196F3) for the warehouse, green (#4CAF50) for available stock indicators, and orange (#FF9800) for allocation routes. Save as `inventory.svg`.

## Performance Tips

1. **Cache inventory data**: Retrieve inventory once and process multiple allocations
2. **Batch processing**: Process multiple orders in a single workflow execution
3. **Async updates**: Update reservations asynchronously after allocation
4. **Pre-calculate ATP**: Store ATP values in database for fast lookups

## Notes

- This is a pure calculation node - it doesn't update inventory databases
- Always follow allocation with inventory reservation/update in your WMS
- Consider timezone differences when dealing with incoming inventory dates
- Test allocation strategies with your actual data to find optimal configuration
- Use with the Order Routing node for complete fulfillment automation
