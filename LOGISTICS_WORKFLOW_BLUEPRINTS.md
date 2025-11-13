# n8n Logistics Workflow Blueprints

This document provides detailed, implementable workflow blueprints for common OMS/WMS scenarios in n8n. Each blueprint includes node configuration, data structures, and implementation notes.

---

## Blueprint Index

1. [Multi-Channel Order Ingestion & Normalization](#1-multi-channel-order-ingestion--normalization)
2. [Intelligent Order Routing & Warehouse Allocation](#2-intelligent-order-routing--warehouse-allocation)
3. [Inventory Synchronization Across Platforms](#3-inventory-synchronization-across-platforms)
4. [Automated Shipping Label Generation](#4-automated-shipping-label-generation)
5. [Return Authorization (RMA) Workflow](#5-return-authorization-rma-workflow)
6. [Backorder Management & Auto-Fulfillment](#6-backorder-management--auto-fulfillment)
7. [Low Stock Alert & Auto-Reordering](#7-low-stock-alert--auto-reordering)
8. [Daily Operations Dashboard](#8-daily-operations-dashboard)

---

## 1. Multi-Channel Order Ingestion & Normalization

### Purpose
Capture orders from multiple e-commerce platforms, normalize data into a standard schema, and route to fulfillment.

### Workflow Diagram
```
┌─────────────┐     ┌──────────────┐     ┌─────────────┐     ┌──────────────┐
│   Shopify   │────▶│  Normalize   │────▶│  Validate   │────▶│ Save to DB   │
│   Trigger   │     │  Order Data  │     │   & Enrich  │     │   & Route    │
└─────────────┘     └──────────────┘     └─────────────┘     └──────────────┘
        │
┌───────▼─────────┐
│  WooCommerce    │
│    Trigger      │
└─────────────────┘
        │
┌───────▼─────────┐
│    Magento      │
│    Trigger      │
└─────────────────┘
```

### Node Configuration

#### Node 1: Shopify Trigger
```json
{
  "node": "ShopifyTrigger",
  "type": "n8n-nodes-base.shopifyTrigger",
  "parameters": {
    "topic": "orders/create"
  },
  "credentials": "shopifyApi"
}
```

#### Node 2: WooCommerce Trigger (Parallel Workflow)
```json
{
  "node": "WooCommerceTrigger",
  "type": "n8n-nodes-base.wooCommerceTrigger",
  "parameters": {
    "event": "order.created"
  },
  "credentials": "wooCommerceApi"
}
```

#### Node 3: Normalize Order Data (Function Node)
```javascript
// This node receives orders from any platform and normalizes to standard schema
const items = $input.all();
const normalizedOrders = [];

for (const item of items) {
  const source = item.json.__metadata?.source || 'unknown';

  let normalizedOrder = {};

  if (source === 'shopify') {
    normalizedOrder = {
      orderId: `SHOP-${item.json.id}`,
      source: 'shopify',
      sourceOrderId: item.json.id,
      orderNumber: item.json.name,
      orderDate: item.json.created_at,
      customer: {
        customerId: item.json.customer.id,
        email: item.json.email,
        firstName: item.json.customer.first_name,
        lastName: item.json.customer.last_name,
        phone: item.json.customer.phone
      },
      shippingAddress: {
        name: item.json.shipping_address.name,
        address1: item.json.shipping_address.address1,
        address2: item.json.shipping_address.address2,
        city: item.json.shipping_address.city,
        state: item.json.shipping_address.province_code,
        zip: item.json.shipping_address.zip,
        country: item.json.shipping_address.country_code,
        phone: item.json.shipping_address.phone
      },
      billingAddress: {
        name: item.json.billing_address.name,
        address1: item.json.billing_address.address1,
        address2: item.json.billing_address.address2,
        city: item.json.billing_address.city,
        state: item.json.billing_address.province_code,
        zip: item.json.billing_address.zip,
        country: item.json.billing_address.country_code
      },
      lineItems: item.json.line_items.map(li => ({
        sku: li.sku,
        name: li.name,
        quantity: li.quantity,
        price: parseFloat(li.price),
        totalPrice: parseFloat(li.price) * li.quantity,
        productId: li.product_id,
        variantId: li.variant_id
      })),
      totals: {
        subtotal: parseFloat(item.json.subtotal_price),
        tax: parseFloat(item.json.total_tax),
        shipping: parseFloat(item.json.total_shipping_price_set?.shop_money?.amount || 0),
        discount: parseFloat(item.json.total_discounts),
        total: parseFloat(item.json.total_price)
      },
      shippingMethod: item.json.shipping_lines[0]?.title || 'Standard',
      paymentMethod: item.json.payment_gateway_names[0] || 'Unknown',
      notes: item.json.note,
      tags: item.json.tags ? item.json.tags.split(', ') : [],
      status: 'pending',
      createdAt: new Date().toISOString()
    };
  }
  else if (source === 'woocommerce') {
    normalizedOrder = {
      orderId: `WC-${item.json.id}`,
      source: 'woocommerce',
      sourceOrderId: item.json.id,
      orderNumber: item.json.number,
      orderDate: item.json.date_created,
      customer: {
        customerId: item.json.customer_id,
        email: item.json.billing.email,
        firstName: item.json.billing.first_name,
        lastName: item.json.billing.last_name,
        phone: item.json.billing.phone
      },
      shippingAddress: {
        name: `${item.json.shipping.first_name} ${item.json.shipping.last_name}`,
        address1: item.json.shipping.address_1,
        address2: item.json.shipping.address_2,
        city: item.json.shipping.city,
        state: item.json.shipping.state,
        zip: item.json.shipping.postcode,
        country: item.json.shipping.country,
        phone: item.json.billing.phone
      },
      billingAddress: {
        name: `${item.json.billing.first_name} ${item.json.billing.last_name}`,
        address1: item.json.billing.address_1,
        address2: item.json.billing.address_2,
        city: item.json.billing.city,
        state: item.json.billing.state,
        zip: item.json.billing.postcode,
        country: item.json.billing.country
      },
      lineItems: item.json.line_items.map(li => ({
        sku: li.sku,
        name: li.name,
        quantity: li.quantity,
        price: parseFloat(li.price),
        totalPrice: parseFloat(li.total),
        productId: li.product_id,
        variantId: li.variation_id
      })),
      totals: {
        subtotal: parseFloat(item.json.total) - parseFloat(item.json.total_tax) - parseFloat(item.json.shipping_total),
        tax: parseFloat(item.json.total_tax),
        shipping: parseFloat(item.json.shipping_total),
        discount: parseFloat(item.json.discount_total),
        total: parseFloat(item.json.total)
      },
      shippingMethod: item.json.shipping_lines[0]?.method_title || 'Standard',
      paymentMethod: item.json.payment_method_title,
      notes: item.json.customer_note,
      tags: [],
      status: 'pending',
      createdAt: new Date().toISOString()
    };
  }
  // Add Magento normalization here...

  normalizedOrders.push({ json: normalizedOrder });
}

return normalizedOrders;
```

#### Node 4: Validate & Enrich (Function Node)
```javascript
// Validation and enrichment logic
const items = $input.all();
const validatedOrders = [];

for (const item of items) {
  const order = item.json;

  // Validation rules
  const validations = {
    hasLineItems: order.lineItems && order.lineItems.length > 0,
    hasShippingAddress: order.shippingAddress && order.shippingAddress.address1,
    hasCustomer: order.customer && order.customer.email,
    hasValidTotal: order.totals.total > 0,
    allSkusPresent: order.lineItems.every(li => li.sku && li.sku !== '')
  };

  const isValid = Object.values(validations).every(v => v === true);

  if (!isValid) {
    // Flag for manual review
    order.status = 'validation_failed';
    order.validationErrors = Object.entries(validations)
      .filter(([key, value]) => !value)
      .map(([key]) => key);
  } else {
    order.status = 'validated';
  }

  // Enrichment
  order.metadata = {
    isInternational: order.shippingAddress.country !== 'US',
    isPriority: order.tags.includes('priority') || order.tags.includes('vip'),
    requiresSignature: order.totals.total > 500,
    isBackordered: false, // Will be set by inventory check
    estimatedWeight: order.lineItems.reduce((sum, li) => sum + (li.quantity * 0.5), 0), // Estimate
    needsInsurance: order.totals.total > 100
  };

  // Calculate priority score (for routing)
  let priorityScore = 0;
  if (order.metadata.isPriority) priorityScore += 100;
  if (order.shippingMethod.includes('Express')) priorityScore += 50;
  if (order.shippingMethod.includes('2-Day')) priorityScore += 30;
  if (order.totals.total > 1000) priorityScore += 20;
  order.metadata.priorityScore = priorityScore;

  validatedOrders.push({ json: order });
}

return validatedOrders;
```

#### Node 5: Save to Database (PostgreSQL Node)
```json
{
  "node": "PostgreSQL",
  "type": "n8n-nodes-base.postgres",
  "operation": "insert",
  "parameters": {
    "table": "orders",
    "columns": "order_id, source, order_number, order_date, customer_data, shipping_address, billing_address, line_items, totals, status, metadata, created_at",
    "additionalFields": {}
  }
}
```

#### Node 6: Route to Fulfillment (IF Node)
```json
{
  "node": "Route by Status",
  "type": "n8n-nodes-base.if",
  "parameters": {
    "conditions": {
      "boolean": [
        {
          "value1": "={{ $json.status }}",
          "value2": "validated"
        }
      ]
    }
  },
  "outputs": {
    "true": "Check Inventory",
    "false": "Flag for Review"
  }
}
```

### Implementation Notes
- Store normalized orders in PostgreSQL or MongoDB
- Use JSON columns for flexible schema storage
- Add indexes on `orderId`, `status`, `orderDate` for performance
- Implement idempotency check to prevent duplicate orders
- Consider adding fraud check integration (Signifyd, Riskified)

---

## 2. Intelligent Order Routing & Warehouse Allocation

### Purpose
Route orders to the optimal fulfillment center based on inventory availability, shipping cost, and business rules.

### Workflow Diagram
```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│ New Order    │────▶│ Get Inventory│────▶│  Calculate   │
│ (Validated)  │     │ by Warehouse │     │ Shipping Cost│
└──────────────┘     └──────────────┘     └──────────────┘
                                                  │
                                                  ▼
                                         ┌──────────────┐
                                         │   Apply      │
                                         │ Routing Rules│
                                         └──────────────┘
                                                  │
                        ┌─────────────────────────┼─────────────────────────┐
                        ▼                         ▼                         ▼
                ┌───────────────┐         ┌───────────────┐       ┌───────────────┐
                │  Warehouse A  │         │  Warehouse B  │       │  Backorder    │
                │  (East Coast) │         │  (West Coast) │       │   Queue       │
                └───────────────┘         └───────────────┘       └───────────────┘
```

### Node Configuration

#### Node 1: Get Inventory by Warehouse (HTTP Request or ERP Node)
```javascript
// Function node to get inventory from ERP/WMS
const order = $input.all()[0].json;
const skus = order.lineItems.map(li => li.sku);

// Query inventory from multiple warehouses
// This would typically be an HTTP Request to your ERP API
const warehouses = [
  { id: 'WH-EAST', name: 'East Coast DC', location: 'NJ' },
  { id: 'WH-WEST', name: 'West Coast DC', location: 'CA' },
  { id: 'WH-CENTRAL', name: 'Central DC', location: 'TX' }
];

// Mock inventory check (replace with actual ERP API call)
const inventoryByWarehouse = warehouses.map(wh => {
  return {
    warehouseId: wh.id,
    warehouseName: wh.name,
    location: wh.location,
    inventory: skus.map(sku => ({
      sku: sku,
      available: Math.floor(Math.random() * 100), // Replace with actual API call
      reserved: Math.floor(Math.random() * 20),
      onOrder: Math.floor(Math.random() * 50)
    })),
    canFulfill: true // Will calculate below
  };
});

// Check if each warehouse can fulfill the entire order
inventoryByWarehouse.forEach(wh => {
  wh.canFulfill = order.lineItems.every(li => {
    const inv = wh.inventory.find(i => i.sku === li.sku);
    return inv && inv.available >= li.quantity;
  });
});

return [{
  json: {
    order: order,
    inventoryByWarehouse: inventoryByWarehouse
  }
}];
```

#### Node 2: Calculate Shipping Cost (Function or HTTP Request)
```javascript
// Calculate estimated shipping cost from each warehouse
const data = $input.all()[0].json;
const order = data.order;
const inventoryByWarehouse = data.inventoryByWarehouse;

// Shipping cost estimation (replace with actual carrier API)
const shippingRates = inventoryByWarehouse.map(wh => {
  // Simple distance-based estimation (replace with carrier API)
  const destinationState = order.shippingAddress.state;
  const originState = wh.location;

  // Simplified cost model
  let baseCost = 5.00;
  if (originState !== destinationState) baseCost += 3.00;
  if (order.metadata.isInternational) baseCost += 20.00;

  // Weight-based pricing
  const weightCost = order.metadata.estimatedWeight * 0.50;

  // Speed-based pricing
  let speedMultiplier = 1.0;
  if (order.shippingMethod.includes('Express')) speedMultiplier = 2.5;
  if (order.shippingMethod.includes('2-Day')) speedMultiplier = 1.5;

  const totalShippingCost = (baseCost + weightCost) * speedMultiplier;

  return {
    warehouseId: wh.warehouseId,
    warehouseName: wh.warehouseName,
    estimatedCost: parseFloat(totalShippingCost.toFixed(2)),
    estimatedDays: speedMultiplier === 2.5 ? 1 : speedMultiplier === 1.5 ? 2 : 5
  };
});

return [{
  json: {
    order: order,
    inventoryByWarehouse: inventoryByWarehouse,
    shippingRates: shippingRates
  }
}];
```

#### Node 3: Apply Routing Rules (Function Node)
```javascript
// Intelligent routing decision engine
const data = $input.all()[0].json;
const order = data.order;
const inventoryByWarehouse = data.inventoryByWarehouse;
const shippingRates = data.shippingRates;

// Filter to warehouses that can fulfill
const eligibleWarehouses = inventoryByWarehouse.filter(wh => wh.canFulfill);

if (eligibleWarehouses.length === 0) {
  // No warehouse can fulfill - send to backorder
  return [{
    json: {
      order: order,
      routingDecision: 'BACKORDER',
      reason: 'Insufficient inventory at all warehouses'
    }
  }];
}

// Scoring algorithm
const scoredWarehouses = eligibleWarehouses.map(wh => {
  const shippingRate = shippingRates.find(sr => sr.warehouseId === wh.warehouseId);

  let score = 0;

  // Rule 1: Prefer lower shipping cost (weight: 40%)
  const maxCost = Math.max(...shippingRates.map(sr => sr.estimatedCost));
  const costScore = ((maxCost - shippingRate.estimatedCost) / maxCost) * 40;
  score += costScore;

  // Rule 2: Prefer faster delivery (weight: 30%)
  const deliveryScore = shippingRate.estimatedDays <= 2 ? 30 : 15;
  score += deliveryScore;

  // Rule 3: Prefer warehouses with more inventory buffer (weight: 20%)
  const avgInventoryLevel = wh.inventory.reduce((sum, inv) => {
    const orderQty = order.lineItems.find(li => li.sku === inv.sku)?.quantity || 0;
    return sum + ((inv.available - orderQty) / orderQty);
  }, 0) / wh.inventory.length;
  const bufferScore = Math.min(avgInventoryLevel * 10, 20);
  score += bufferScore;

  // Rule 4: Business rules (weight: 10%)
  let businessScore = 0;
  if (order.metadata.isPriority && wh.warehouseId === 'WH-EAST') businessScore += 10; // VIP orders from East
  if (order.metadata.isInternational && wh.location === 'CA') businessScore += 10; // International from CA
  score += businessScore;

  return {
    warehouseId: wh.warehouseId,
    warehouseName: wh.warehouseName,
    score: score,
    shippingCost: shippingRate.estimatedCost,
    estimatedDays: shippingRate.estimatedDays
  };
});

// Select warehouse with highest score
const selectedWarehouse = scoredWarehouses.reduce((best, current) =>
  current.score > best.score ? current : best
);

return [{
  json: {
    order: order,
    routingDecision: 'ROUTE_TO_WAREHOUSE',
    selectedWarehouse: selectedWarehouse,
    allScores: scoredWarehouses
  }
}];
```

#### Node 4: Reserve Inventory (ERP/WMS API Call)
```json
{
  "node": "Reserve Inventory",
  "type": "n8n-nodes-base.httpRequest",
  "parameters": {
    "method": "POST",
    "url": "https://your-erp.com/api/inventory/reserve",
    "authentication": "headerAuth",
    "jsonParameters": true,
    "bodyParametersJson": "={{ JSON.stringify({\n  orderId: $json.order.orderId,\n  warehouseId: $json.selectedWarehouse.warehouseId,\n  lineItems: $json.order.lineItems\n}) }}"
  }
}
```

#### Node 5: Update Order & Notify (Multiple Nodes)
```javascript
// Update order with warehouse assignment
const data = $input.all()[0].json;

return [{
  json: {
    orderId: data.order.orderId,
    status: 'routed',
    assignedWarehouse: data.selectedWarehouse.warehouseId,
    estimatedShipDate: new Date(Date.now() + 86400000).toISOString(), // +1 day
    routingDetails: data.allScores
  }
}];
```

### Implementation Notes
- Cache inventory data for performance (refresh every 5 minutes)
- Implement split-order logic if no single warehouse can fulfill
- Add override capability for manual routing by operations team
- Log all routing decisions for analytics
- Consider time zones for same-day cutoff times
- Implement load balancing if warehouses are equally viable

---

## 3. Inventory Synchronization Across Platforms

### Purpose
Keep inventory levels synchronized across all sales channels in real-time to prevent overselling.

### Workflow Diagram
```
┌──────────────┐
│   ERP/WMS    │ (Source of Truth)
│ Inventory    │
│   Change     │
└──────┬───────┘
       │
       ▼
┌──────────────┐
│  Calculate   │
│ Available to │
│   Sell (ATS) │
└──────┬───────┘
       │
       ├────────────┐────────────┐────────────┐
       ▼            ▼            ▼            ▼
  ┌────────┐  ┌─────────┐  ┌─────────┐  ┌─────────┐
  │Shopify │  │WooComm  │  │ Magento │  │ Amazon  │
  │ Update │  │ Update  │  │ Update  │  │ Update  │
  └────────┘  └─────────┘  └─────────┘  └─────────┘
```

### Node Configuration

#### Node 1: Trigger on Inventory Change
```json
{
  "node": "Webhook",
  "type": "n8n-nodes-base.webhook",
  "parameters": {
    "path": "inventory-change",
    "responseMode": "responseNode",
    "options": {}
  }
}
```

Expected webhook payload:
```json
{
  "sku": "PROD-123",
  "warehouseId": "WH-EAST",
  "change": {
    "onHand": 150,
    "reserved": 45,
    "available": 105,
    "inTransit": 50
  },
  "timestamp": "2025-11-13T10:30:00Z"
}
```

#### Node 2: Calculate Available-to-Sell (Function Node)
```javascript
// Calculate ATS across all warehouses
const inventoryChange = $input.all()[0].json;
const sku = inventoryChange.sku;

// Get inventory from all warehouses (API call)
const allWarehouses = [
  { id: 'WH-EAST', onHand: 150, reserved: 45, safetyStock: 20 },
  { id: 'WH-WEST', onHand: 200, reserved: 60, safetyStock: 30 },
  { id: 'WH-CENTRAL', onHand: 80, reserved: 20, safetyStock: 10 }
];

// Calculate total ATS
let totalOnHand = 0;
let totalReserved = 0;
let totalSafetyStock = 0;

allWarehouses.forEach(wh => {
  totalOnHand += wh.onHand;
  totalReserved += wh.reserved;
  totalSafetyStock += wh.safetyStock;
});

const availableToSell = totalOnHand - totalReserved - totalSafetyStock;

// Round down to nearest safe number (buffer)
const bufferPercentage = 0.05; // Hold back 5% for safety
const publishableQuantity = Math.floor(availableToSell * (1 - bufferPercentage));

return [{
  json: {
    sku: sku,
    inventory: {
      totalOnHand: totalOnHand,
      totalReserved: totalReserved,
      totalSafetyStock: totalSafetyStock,
      availableToSell: availableToSell,
      publishableQuantity: Math.max(0, publishableQuantity) // Never negative
    },
    warehouses: allWarehouses,
    lastUpdated: new Date().toISOString()
  }
}];
```

#### Node 3-6: Update E-Commerce Platforms (Parallel)

**Shopify Update:**
```json
{
  "node": "Update Shopify",
  "type": "n8n-nodes-base.shopify",
  "parameters": {
    "resource": "product",
    "operation": "update",
    "productId": "={{ $json.shopifyProductId }}",
    "updateFields": {
      "variants": [{
        "sku": "={{ $json.sku }}",
        "inventory_quantity": "={{ $json.inventory.publishableQuantity }}"
      }]
    }
  }
}
```

**WooCommerce Update:**
```json
{
  "node": "Update WooCommerce",
  "type": "n8n-nodes-base.wooCommerce",
  "parameters": {
    "resource": "product",
    "operation": "update",
    "productId": "={{ $json.wooProductId }}",
    "updateFields": {
      "stock_quantity": "={{ $json.inventory.publishableQuantity }}",
      "stock_status": "={{ $json.inventory.publishableQuantity > 0 ? 'instock' : 'outofstock' }}"
    }
  }
}
```

**Magento Update:**
```json
{
  "node": "Update Magento",
  "type": "n8n-nodes-base.httpRequest",
  "parameters": {
    "method": "PUT",
    "url": "https://your-magento.com/rest/V1/products/{{ $json.sku }}",
    "authentication": "headerAuth",
    "jsonParameters": true,
    "bodyParametersJson": "={{ JSON.stringify({\n  product: {\n    extension_attributes: {\n      stock_item: {\n        qty: $json.inventory.publishableQuantity,\n        is_in_stock: $json.inventory.publishableQuantity > 0\n      }\n    }\n  }\n}) }}"
  }
}
```

#### Node 7: Log Sync Results
```javascript
// Log all sync operations for audit trail
const results = $input.all();

const syncLog = {
  sku: results[0].json.sku,
  quantity: results[0].json.inventory.publishableQuantity,
  timestamp: new Date().toISOString(),
  platforms: results.map(r => ({
    platform: r.json.platform,
    success: r.json.statusCode === 200,
    response: r.json.response
  }))
};

// Save to database
return [{ json: syncLog }];
```

### Implementation Notes
- Implement rate limiting to avoid API throttling
- Use queue system for high-volume inventory updates
- Add retry logic with exponential backoff for failed updates
- Consider using eventual consistency model
- Alert if sync fails repeatedly
- Track sync lag time (source to destination)

---

## 4. Automated Shipping Label Generation

### Purpose
Automatically generate shipping labels when orders are ready to ship, selecting the optimal carrier and service level.

### Workflow Diagram
```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│ Order Ready  │────▶│ Rate Shop    │────▶│  Generate    │────▶│ Update Order │
│   to Ship    │     │   Carriers   │     │    Label     │     │ & Notify     │
└──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘
```

### Node Configuration

#### Node 1: Trigger - Order Ready to Ship
```json
{
  "node": "Schedule or Webhook",
  "type": "n8n-nodes-base.scheduleTrigger",
  "parameters": {
    "rule": {
      "interval": [{
        "field": "minutes",
        "minutesInterval": 15
      }]
    }
  }
}
```

Then query database for orders with status = 'picked' or 'ready_to_ship':
```sql
SELECT * FROM orders
WHERE status = 'ready_to_ship'
AND shipping_label_generated = false
```

#### Node 2: Rate Shop Carriers (HTTP Request)
```javascript
// Rate shop across multiple carriers
const order = $input.all()[0].json;

// EasyPost API example (multi-carrier aggregator)
const rateShopRequest = {
  method: 'POST',
  url: 'https://api.easypost.com/v2/shipments',
  headers: {
    'Authorization': `Bearer ${process.env.EASYPOST_API_KEY}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    shipment: {
      to_address: {
        name: order.shippingAddress.name,
        street1: order.shippingAddress.address1,
        street2: order.shippingAddress.address2,
        city: order.shippingAddress.city,
        state: order.shippingAddress.state,
        zip: order.shippingAddress.zip,
        country: order.shippingAddress.country,
        phone: order.shippingAddress.phone
      },
      from_address: {
        name: 'Your Company Warehouse',
        street1: '123 Warehouse Blvd',
        city: 'Jersey City',
        state: 'NJ',
        zip: '07302',
        country: 'US',
        phone: '555-555-5555'
      },
      parcel: {
        length: order.metadata.packageDimensions?.length || 12,
        width: order.metadata.packageDimensions?.width || 10,
        height: order.metadata.packageDimensions?.height || 8,
        weight: order.metadata.estimatedWeight || 16
      }
    }
  })
};

// Response contains rates from multiple carriers
return [{ json: { order, rateShopRequest } }];
```

#### Node 3: Select Best Rate (Function Node)
```javascript
// Analyze rates and select optimal carrier
const data = $input.all()[0].json;
const order = data.order;
const rates = data.rateShopResponse.rates; // Array of rate options

// Filter rates by service level required
let eligibleRates = rates;

if (order.shippingMethod.includes('Express') || order.shippingMethod.includes('Overnight')) {
  eligibleRates = rates.filter(r =>
    r.service.includes('Express') ||
    r.service.includes('Overnight') ||
    r.delivery_days <= 1
  );
} else if (order.shippingMethod.includes('2-Day')) {
  eligibleRates = rates.filter(r =>
    r.service.includes('2Day') ||
    r.delivery_days <= 2
  );
} else {
  // Standard shipping - any ground service
  eligibleRates = rates.filter(r =>
    r.service.includes('Ground') ||
    r.service.includes('Standard')
  );
}

// Select cheapest eligible rate
const selectedRate = eligibleRates.reduce((cheapest, current) =>
  parseFloat(current.rate) < parseFloat(cheapest.rate) ? current : cheapest
);

return [{
  json: {
    order: order,
    selectedRate: selectedRate,
    savingsVsRetail: (order.totals.shipping - parseFloat(selectedRate.rate)).toFixed(2)
  }
}];
```

#### Node 4: Purchase Label (HTTP Request)
```json
{
  "node": "Purchase Shipping Label",
  "type": "n8n-nodes-base.httpRequest",
  "parameters": {
    "method": "POST",
    "url": "https://api.easypost.com/v2/shipments/{{ $json.selectedRate.shipment_id }}/buy",
    "authentication": "headerAuth",
    "jsonParameters": true,
    "bodyParametersJson": "={{ JSON.stringify({ rate: { id: $json.selectedRate.id } }) }}"
  }
}
```

Response includes:
- `tracking_code`: Tracking number
- `postage_label.label_url`: URL to download label PDF
- `postage_label.label_pdf_url`: Direct PDF URL

#### Node 5: Update Order with Tracking (Database Update)
```sql
UPDATE orders
SET
  status = 'shipped',
  shipping_label_generated = true,
  tracking_number = '{{$json.tracking_code}}',
  label_url = '{{$json.postage_label.label_pdf_url}}',
  carrier = '{{$json.selectedRate.carrier}}',
  service_level = '{{$json.selectedRate.service}}',
  actual_shipping_cost = {{$json.selectedRate.rate}},
  shipped_at = NOW()
WHERE order_id = '{{$json.order.orderId}}'
```

#### Node 6: Send Shipment Notification (Email/SMS)
```javascript
// Generate shipping notification
const order = $input.all()[0].json.order;
const tracking = $input.all()[0].json.tracking_code;
const carrier = $input.all()[0].json.selectedRate.carrier;

const emailBody = `
Dear ${order.customer.firstName},

Great news! Your order #${order.orderNumber} has shipped!

Tracking Number: ${tracking}
Carrier: ${carrier}
Estimated Delivery: ${new Date(Date.now() + 5*86400000).toLocaleDateString()}

Track your package: https://track.your-company.com/${tracking}

Items Shipped:
${order.lineItems.map(li => `- ${li.name} (Qty: ${li.quantity})`).join('\n')}

Thank you for your order!
`;

return [{
  json: {
    to: order.customer.email,
    subject: `Your order #${order.orderNumber} has shipped!`,
    body: emailBody,
    sms: order.customer.phone ? `Your order #${order.orderNumber} has shipped! Track: ${tracking}` : null
  }
}];
```

### Implementation Notes
- Batch label generation to reduce API calls
- Store label PDFs locally for quick reprinting
- Implement void/refund workflow for cancelled labels
- Track carrier performance (on-time delivery %)
- Consider carrier contracts for better rates
- Add insurance for high-value shipments
- Implement address validation before label generation

---

## 5. Return Authorization (RMA) Workflow

### Purpose
Automate the return request process, generate return labels, and manage return disposition.

### Workflow Diagram
```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Customer   │────▶│   Validate   │────▶│   Generate   │────▶│    Create    │
│Return Request│     │  Eligibility │     │ Return Label │     │   RMA Record │
└──────────────┘     └──────┬───────┘     └──────────────┘     └──────┬───────┘
                             │                                          │
                             │ Not Eligible                             │
                             ▼                                          ▼
                      ┌─────────────┐                           ┌─────────────┐
                      │   Decline   │                           │    Email    │
                      │ with Reason │                           │   Customer  │
                      └─────────────┘                           └─────────────┘
```

### Node Configuration

#### Node 1: Return Request Trigger (Webhook or Form)
```json
{
  "node": "Return Request Webhook",
  "type": "n8n-nodes-base.webhook",
  "parameters": {
    "path": "return-request",
    "responseMode": "lastNode"
  }
}
```

Expected payload:
```json
{
  "orderNumber": "SHOP-12345",
  "customerEmail": "customer@example.com",
  "returnItems": [
    {
      "sku": "PROD-123",
      "quantity": 1,
      "reason": "wrong_size",
      "condition": "unopened"
    }
  ],
  "requestedResolution": "refund", // or "exchange"
  "comments": "Ordered wrong size"
}
```

#### Node 2: Validate Eligibility (Function Node)
```javascript
// Check return eligibility
const returnRequest = $input.all()[0].json;

// Get original order from database
const order = await $fetch('https://your-api.com/orders/' + returnRequest.orderNumber);

// Validation rules
const validations = {
  orderExists: !!order,
  withinReturnWindow: false,
  itemsEligible: false,
  notAlreadyReturned: false
};

if (order) {
  // Check return window (30 days)
  const orderDate = new Date(order.orderDate);
  const daysSinceOrder = (Date.now() - orderDate.getTime()) / (1000 * 60 * 60 * 24);
  validations.withinReturnWindow = daysSinceOrder <= 30;

  // Check if items are returnable
  validations.itemsEligible = returnRequest.returnItems.every(ri => {
    const orderItem = order.lineItems.find(li => li.sku === ri.sku);
    if (!orderItem) return false;

    // Check product return policy (some items may be final sale)
    const product = $node["Get Product Info"].json[ri.sku];
    return product && product.returnable !== false;
  });

  // Check if already returned
  validations.notAlreadyReturned = !order.hasReturn;
}

const isEligible = Object.values(validations).every(v => v === true);

if (!isEligible) {
  // Prepare decline message
  const reasons = [];
  if (!validations.orderExists) reasons.push("Order not found");
  if (!validations.withinReturnWindow) reasons.push("Outside 30-day return window");
  if (!validations.itemsEligible) reasons.push("Items are not eligible for return");
  if (!validations.notAlreadyReturned) reasons.push("Return already processed");

  return [{
    json: {
      eligible: false,
      order: order,
      returnRequest: returnRequest,
      declineReasons: reasons
    }
  }];
}

// Eligible - proceed
return [{
  json: {
    eligible: true,
    order: order,
    returnRequest: returnRequest
  }
}];
```

#### Node 3: Route by Eligibility (IF Node)
```json
{
  "node": "Check Eligibility",
  "type": "n8n-nodes-base.if",
  "parameters": {
    "conditions": {
      "boolean": [{
        "value1": "={{ $json.eligible }}",
        "value2": true
      }]
    }
  }
}
```

#### Node 4: Generate RMA Number (Function Node)
```javascript
// Generate unique RMA number
const data = $input.all()[0].json;
const timestamp = Date.now().toString(36).toUpperCase();
const random = Math.random().toString(36).substr(2, 5).toUpperCase();
const rmaNumber = `RMA-${timestamp}-${random}`;

return [{
  json: {
    ...data,
    rmaNumber: rmaNumber,
    rmaCreatedAt: new Date().toISOString()
  }
}];
```

#### Node 5: Generate Return Label (HTTP Request - Carrier API)
```javascript
// Generate prepaid return label
const data = $input.all()[0].json;
const order = data.order;

// Use EasyPost or carrier API
const returnLabelRequest = {
  method: 'POST',
  url: 'https://api.easypost.com/v2/shipments',
  body: JSON.stringify({
    shipment: {
      to_address: {
        // Your warehouse return address
        name: 'Returns Department',
        street1: '123 Warehouse Blvd',
        city: 'Jersey City',
        state: 'NJ',
        zip: '07302',
        country: 'US'
      },
      from_address: {
        // Customer's address
        name: order.shippingAddress.name,
        street1: order.shippingAddress.address1,
        city: order.shippingAddress.city,
        state: order.shippingAddress.state,
        zip: order.shippingAddress.zip,
        country: order.shippingAddress.country
      },
      parcel: {
        length: 12,
        width: 10,
        height: 8,
        weight: 16
      }
    }
  })
};

return [{ json: { ...data, returnLabelRequest } }];
```

#### Node 6: Create RMA Record (Database Insert)
```sql
INSERT INTO returns (
  rma_number,
  order_id,
  customer_email,
  return_items,
  reason,
  requested_resolution,
  return_label_url,
  return_tracking_number,
  status,
  created_at
) VALUES (
  '{{$json.rmaNumber}}',
  '{{$json.order.orderId}}',
  '{{$json.returnRequest.customerEmail}}',
  '{{$json.returnRequest.returnItems}}',
  '{{$json.returnRequest.returnItems[0].reason}}',
  '{{$json.returnRequest.requestedResolution}}',
  '{{$json.returnLabel.label_url}}',
  '{{$json.returnLabel.tracking_code}}',
  'pending_receipt',
  NOW()
)
```

#### Node 7: Email Return Instructions
```javascript
// Send return authorization email
const data = $input.all()[0].json;

const emailBody = `
Dear ${data.order.customer.firstName},

Your return request has been approved!

RMA Number: ${data.rmaNumber}
Original Order: ${data.order.orderNumber}

RETURN INSTRUCTIONS:
1. Print the attached return label
2. Package items securely in original packaging if possible
3. Attach the return label to the outside of the package
4. Drop off at any ${data.returnLabel.carrier} location

Return Tracking: ${data.returnLabel.tracking_code}

Items Being Returned:
${data.returnRequest.returnItems.map(ri => `- ${ri.sku} (Qty: ${ri.quantity})`).join('\n')}

IMPORTANT:
- Returns must be received within 14 days
- Items must be in original condition
- Refund will be processed within 3-5 business days after receipt

Questions? Reply to this email or call us at 1-800-XXX-XXXX

Thank you!
`;

return [{
  json: {
    to: data.returnRequest.customerEmail,
    subject: `Return Approved - RMA #${data.rmaNumber}`,
    body: emailBody,
    attachments: [{
      filename: `return-label-${data.rmaNumber}.pdf`,
      url: data.returnLabel.label_pdf_url
    }]
  }
}];
```

### Implementation Notes
- Implement restocking fee logic for opened items
- Add photo upload for damaged item claims
- Track return reasons for product quality insights
- Set up alerts for high return rates on specific products
- Implement exchange workflow (send replacement before receiving return)
- Add fraud detection for serial returners

---

## 6. Backorder Management & Auto-Fulfillment

### Purpose
Manage products that are out of stock, accept backorders, and automatically fulfill when inventory is replenished.

### Workflow Diagram
```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│ Order Placed │────▶│   Check      │────▶│   Create     │
│ (Out of Stock)│     │  Inventory   │     │  Backorder   │
└──────────────┘     └──────────────┘     └──────────────┘
                                                  │
                                                  ▼
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Fulfill    │◀────│   Allocate   │◀────│  Inventory   │
│   Backorder  │     │   Inventory  │     │ Replenished  │
└──────────────┘     └──────────────┘     └──────────────┘
```

### Node Configuration

#### Node 1: Create Backorder (Function Node)
```javascript
// Order has insufficient inventory - create backorder
const order = $input.all()[0].json;
const inventoryCheck = $input.all()[0].json.inventoryCheck;

// Identify which items are backordered
const backorderedItems = order.lineItems.filter(li => {
  const inv = inventoryCheck.find(i => i.sku === li.sku);
  return !inv || inv.available < li.quantity;
}).map(li => {
  const inv = inventoryCheck.find(i => i.sku === li.sku);
  return {
    sku: li.sku,
    quantityOrdered: li.quantity,
    quantityAvailable: inv?.available || 0,
    quantityBackordered: li.quantity - (inv?.available || 0),
    estimatedRestockDate: inv?.nextReceiptDate || null
  };
});

const backorder = {
  backorderId: `BO-${order.orderId}`,
  orderId: order.orderId,
  customerEmail: order.customer.email,
  items: backorderedItems,
  status: 'pending',
  createdAt: new Date().toISOString(),
  estimatedFulfillmentDate: null, // Will be calculated
  notificationsSent: 0
};

return [{ json: { order, backorder } }];
```

#### Node 2: Save Backorder to Database
```sql
INSERT INTO backorders (
  backorder_id,
  order_id,
  customer_email,
  items,
  status,
  created_at
) VALUES (
  '{{$json.backorder.backorderId}}',
  '{{$json.order.orderId}}',
  '{{$json.backorder.customerEmail}}',
  '{{JSON.stringify($json.backorder.items)}}',
  'pending',
  NOW()
)
```

#### Node 3: Notify Customer of Backorder
```javascript
// Send backorder notification
const data = $input.all()[0].json;
const order = data.order;
const backorder = data.backorder;

const emailBody = `
Dear ${order.customer.firstName},

Thank you for your order #${order.orderNumber}!

Some items in your order are currently out of stock and on backorder:

${backorder.items.map(bi => `
- ${bi.sku}
  Ordered: ${bi.quantityOrdered}
  Backordered: ${bi.quantityBackordered}
  ${bi.estimatedRestockDate ? `Estimated Restock: ${new Date(bi.estimatedRestockDate).toLocaleDateString()}` : ''}
`).join('\n')}

We'll ship your order as soon as inventory is available, and you'll receive a shipping notification.

Your payment has NOT been charged yet. We only charge when we ship.

Want to cancel? Reply to this email or visit: ${process.env.ORDER_MANAGEMENT_URL}/${order.orderId}

Thank you for your patience!
`;

return [{
  json: {
    to: order.customer.email,
    subject: `Order #${order.orderNumber} - Items on Backorder`,
    body: emailBody
  }
}];
```

#### Node 4: Daily Backorder Check (Schedule Trigger)
```json
{
  "node": "Check Backorders Daily",
  "type": "n8n-nodes-base.scheduleTrigger",
  "parameters": {
    "rule": {
      "interval": [{
        "field": "hours",
        "hoursInterval": 4
      }]
    }
  }
}
```

#### Node 5: Get Pending Backorders
```sql
SELECT * FROM backorders
WHERE status = 'pending'
ORDER BY created_at ASC
```

#### Node 6: Check Inventory Availability (For Each Backorder)
```javascript
// Check if backorder can now be fulfilled
const backorders = $input.all();
const fulfillableBackorders = [];

for (const bo of backorders) {
  const backorder = bo.json;

  // Check inventory for each backordered item
  let canFulfill = true;
  const inventoryCheck = [];

  for (const item of backorder.items) {
    // Query ERP/WMS for current inventory
    const inventory = await $fetch(`https://your-erp.com/api/inventory/${item.sku}`);

    inventoryCheck.push({
      sku: item.sku,
      quantityNeeded: item.quantityBackordered,
      quantityAvailable: inventory.available,
      canFulfill: inventory.available >= item.quantityBackordered
    });

    if (inventory.available < item.quantityBackordered) {
      canFulfill = false;
    }
  }

  if (canFulfill) {
    fulfillableBackorders.push({
      json: {
        backorder: backorder,
        inventoryCheck: inventoryCheck,
        readyToFulfill: true
      }
    });
  }
}

return fulfillableBackorders;
```

#### Node 7: Allocate Inventory & Create Order
```javascript
// Convert backorder to regular order
const data = $input.all()[0].json;
const backorder = data.backorder;

// Reserve inventory
for (const item of backorder.items) {
  await $fetch({
    method: 'POST',
    url: 'https://your-erp.com/api/inventory/reserve',
    body: JSON.stringify({
      sku: item.sku,
      quantity: item.quantityBackordered,
      orderId: backorder.orderId,
      reason: 'backorder_fulfillment'
    })
  });
}

// Update order status to ready for fulfillment
await $fetch({
  method: 'PATCH',
  url: `https://your-api.com/orders/${backorder.orderId}`,
  body: JSON.stringify({
    status: 'ready_to_ship',
    backorderFulfilled: true
  })
});

return [{
  json: {
    backorder: backorder,
    status: 'fulfilled',
    fulfilledAt: new Date().toISOString()
  }
}];
```

#### Node 8: Update Backorder Status & Notify Customer
```sql
UPDATE backorders
SET status = 'fulfilled',
    fulfilled_at = NOW()
WHERE backorder_id = '{{$json.backorder.backorderId}}'
```

Then send notification:
```javascript
const emailBody = `
Dear Customer,

Great news! The items on backorder for your order #${backorder.orderId} are now in stock and ready to ship!

Your order will be processed within the next 24 hours and you'll receive a shipping notification.

Thank you for your patience!
`;

return [{
  json: {
    to: backorder.customerEmail,
    subject: `Order #${backorder.orderId} - Backorder Fulfilled!`,
    body: emailBody
  }
}];
```

### Implementation Notes
- Set maximum backorder wait time (e.g., 60 days) before auto-cancelling
- Send weekly status updates to customers with pending backorders
- Implement priority queue (oldest backorders first)
- Consider partial fulfillment if only some items are available
- Track backorder conversion rate and cancellation rate
- Alert procurement team of high backorder levels

---

## 7. Low Stock Alert & Auto-Reordering

### Purpose
Monitor inventory levels, alert when stock is low, and automatically create purchase orders to replenish inventory.

### Workflow Diagram
```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│   Schedule   │────▶│ Check Stock  │────▶│  Calculate   │────▶│   Create PO  │
│  (Daily 6AM) │     │    Levels    │     │ Reorder Qty  │     │  in ERP      │
└──────────────┘     └──────────────┘     └──────────────┘     └──────────────┘
                                                                       │
                                                                       ▼
                                                                ┌──────────────┐
                                                                │  Email to    │
                                                                │   Supplier   │
                                                                └──────────────┘
```

### Node Configuration

#### Node 1: Schedule Trigger
```json
{
  "node": "Daily Inventory Check",
  "type": "n8n-nodes-base.scheduleTrigger",
  "parameters": {
    "rule": {
      "interval": [{
        "field": "cronExpression",
        "expression": "0 6 * * *"
      }]
    }
  }
}
```

#### Node 2: Get All Products with Stock Levels
```sql
SELECT
  p.sku,
  p.name,
  p.supplier_id,
  p.cost,
  p.lead_time_days,
  i.on_hand,
  i.reserved,
  i.available,
  i.reorder_point,
  i.reorder_quantity,
  i.safety_stock,
  COALESCE(po.pending_quantity, 0) as pending_quantity
FROM products p
JOIN inventory i ON p.sku = i.sku
LEFT JOIN (
  SELECT sku, SUM(quantity) as pending_quantity
  FROM purchase_order_items
  WHERE status IN ('pending', 'ordered')
  GROUP BY sku
) po ON p.sku = po.sku
WHERE i.available <= i.reorder_point
```

#### Node 3: Calculate Reorder Quantities (Function Node)
```javascript
// Calculate optimal reorder quantities using Economic Order Quantity (EOQ) formula
const lowStockItems = $input.all();
const reorderRecommendations = [];

for (const item of lowStockItems) {
  const data = item.json;

  // Get demand data (last 90 days sales)
  const salesData = await $fetch(`https://your-api.com/sales/history?sku=${data.sku}&days=90`);
  const avgDailySales = salesData.totalUnits / 90;
  const avgMonthlySales = avgDailySales * 30;

  // Economic Order Quantity (EOQ) = sqrt((2 * D * S) / H)
  // D = Annual demand
  // S = Ordering cost per order
  // H = Holding cost per unit per year
  const annualDemand = avgMonthlySales * 12;
  const orderingCost = 50; // Cost to place and receive an order
  const holdingCostPercent = 0.25; // 25% of item cost per year
  const holdingCost = data.cost * holdingCostPercent;

  const eoq = Math.sqrt((2 * annualDemand * orderingCost) / holdingCost);

  // Round to nearest case pack or minimum order quantity
  const casePack = data.case_pack || 1;
  const minOrderQty = data.min_order_qty || casePack;
  const reorderQty = Math.ceil(eoq / casePack) * casePack;
  const finalReorderQty = Math.max(reorderQty, minOrderQty);

  // Calculate expected stockout date
  const daysUntilStockout = data.available / avgDailySales;
  const expectedStockoutDate = new Date(Date.now() + daysUntilStockout * 86400000);

  // Check if PO already exists
  if (data.pending_quantity > 0) {
    console.log(`Skipping ${data.sku} - PO already exists for ${data.pending_quantity} units`);
    continue;
  }

  reorderRecommendations.push({
    json: {
      sku: data.sku,
      name: data.name,
      supplierId: data.supplier_id,
      currentStock: data.available,
      reorderPoint: data.reorder_point,
      avgDailySales: avgDailySales.toFixed(2),
      daysUntilStockout: Math.floor(daysUntilStockout),
      expectedStockoutDate: expectedStockoutDate.toISOString(),
      recommendedOrderQty: finalReorderQty,
      unitCost: data.cost,
      totalCost: (finalReorderQty * data.cost).toFixed(2),
      leadTimeDays: data.lead_time_days,
      expectedArrival: new Date(Date.now() + data.lead_time_days * 86400000).toISOString()
    }
  });
}

return reorderRecommendations;
```

#### Node 4: Create Purchase Orders (HTTP Request to ERP)
```javascript
// Group reorder items by supplier
const reorderItems = $input.all();
const itemsBySupplier = {};

reorderItems.forEach(item => {
  const supplierId = item.json.supplierId;
  if (!itemsBySupplier[supplierId]) {
    itemsBySupplier[supplierId] = [];
  }
  itemsBySupplier[supplierId].push(item.json);
});

const purchaseOrders = [];

// Create one PO per supplier
for (const [supplierId, items] of Object.entries(itemsBySupplier)) {
  const poNumber = `PO-${Date.now()}-${supplierId}`;
  const totalCost = items.reduce((sum, item) => sum + parseFloat(item.totalCost), 0);

  const po = {
    poNumber: poNumber,
    supplierId: supplierId,
    orderDate: new Date().toISOString(),
    expectedDeliveryDate: new Date(Date.now() + Math.max(...items.map(i => i.leadTimeDays)) * 86400000).toISOString(),
    items: items.map(item => ({
      sku: item.sku,
      name: item.name,
      quantity: item.recommendedOrderQty,
      unitCost: item.unitCost,
      totalCost: item.totalCost
    })),
    subtotal: totalCost.toFixed(2),
    status: 'pending_approval'
  };

  purchaseOrders.push({ json: po });
}

return purchaseOrders;
```

#### Node 5: Save PO to ERP (ERPNext Example)
```json
{
  "node": "Create PO in ERPNext",
  "type": "n8n-nodes-base.erpNext",
  "parameters": {
    "resource": "document",
    "operation": "create",
    "docType": "Purchase Order",
    "properties": {
      "supplier": "={{ $json.supplierId }}",
      "transaction_date": "={{ $json.orderDate }}",
      "schedule_date": "={{ $json.expectedDeliveryDate }}",
      "items": "={{ JSON.stringify($json.items) }}",
      "status": "Draft"
    }
  }
}
```

#### Node 6: Send PO to Supplier (Email)
```javascript
// Generate and send PO email to supplier
const po = $input.all()[0].json;

// Get supplier details
const supplier = await $fetch(`https://your-erp.com/api/suppliers/${po.supplierId}`);

const emailBody = `
Dear ${supplier.name},

Please see attached Purchase Order #${po.poNumber}.

ORDER DETAILS:
PO Number: ${po.poNumber}
Order Date: ${new Date(po.orderDate).toLocaleDateString()}
Expected Delivery: ${new Date(po.expectedDeliveryDate).toLocaleDateString()}

ITEMS:
${po.items.map(item => `
${item.sku} - ${item.name}
Quantity: ${item.quantity}
Unit Price: $${item.unitCost}
Total: $${item.totalCost}
`).join('\n')}

TOTAL: $${po.subtotal}

Please confirm receipt of this order and provide an estimated ship date.

Shipping Address:
[Your Warehouse Address]

Thank you!
`;

return [{
  json: {
    to: supplier.email,
    cc: 'procurement@your-company.com',
    subject: `Purchase Order #${po.poNumber}`,
    body: emailBody,
    attachments: [{
      filename: `PO-${po.poNumber}.pdf`,
      content: '...' // Generate PDF from PO data
    }]
  }
}];
```

#### Node 7: Send Internal Alert
```javascript
// Notify procurement team
const purchaseOrders = $input.all();

const slackMessage = {
  text: "🔔 New Purchase Orders Created",
  blocks: [
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*${purchaseOrders.length} Purchase Order(s) Created*\n\nTotal Value: $${purchaseOrders.reduce((sum, po) => sum + parseFloat(po.json.subtotal), 0).toFixed(2)}`
      }
    },
    {
      type: "divider"
    },
    ...purchaseOrders.map(po => ({
      type: "section",
      text: {
        type: "mrkdwn",
        text: `*${po.json.poNumber}*\nSupplier: ${po.json.supplierId}\nItems: ${po.json.items.length}\nTotal: $${po.json.subtotal}`
      }
    }))
  ]
};

return [{ json: slackMessage }];
```

### Implementation Notes
- Require approval for POs over certain threshold ($10,000+)
- Track supplier lead time accuracy and adjust automatically
- Implement ABC analysis - reorder A items more conservatively
- Consider seasonal demand patterns in calculations
- Track order fill rate and adjust reorder points
- Integrate with supplier EDI systems for automated ordering

---

## 8. Daily Operations Dashboard

### Purpose
Generate a daily summary of key operational metrics and send to stakeholders.

### Workflow Diagram
```
┌──────────────┐
│   Schedule   │
│ (Daily 8AM)  │
└──────┬───────┘
       │
       ▼
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│ Aggregate    │────▶│   Generate   │────▶│  Email to    │
│   Metrics    │     │    Report    │     │ Stakeholders │
└──────────────┘     └──────────────┘     └──────────────┘
```

### Node Configuration

#### Node 1: Schedule Trigger
```json
{
  "node": "Daily Report at 8 AM",
  "type": "n8n-nodes-base.scheduleTrigger",
  "parameters": {
    "rule": {
      "interval": [{
        "field": "cronExpression",
        "expression": "0 8 * * *"
      }]
    }
  }
}
```

#### Node 2: Aggregate Metrics (Multiple SQL Queries in Parallel)

**Query 1: Order Metrics**
```sql
SELECT
  COUNT(*) as total_orders,
  SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending_orders,
  SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END) as shipped_orders,
  SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled_orders,
  SUM(totals->>'total')::numeric as total_revenue,
  AVG(totals->>'total')::numeric as avg_order_value
FROM orders
WHERE DATE(created_at) = CURRENT_DATE - INTERVAL '1 day'
```

**Query 2: Fulfillment Metrics**
```sql
SELECT
  AVG(EXTRACT(EPOCH FROM (shipped_at - created_at))/3600) as avg_fulfillment_hours,
  COUNT(CASE WHEN shipped_at - created_at < INTERVAL '24 hours' THEN 1 END) as same_day_shipments,
  COUNT(CASE WHEN shipped_at - created_at > INTERVAL '48 hours' THEN 1 END) as delayed_shipments
FROM orders
WHERE DATE(created_at) = CURRENT_DATE - INTERVAL '1 day'
AND status = 'shipped'
```

**Query 3: Inventory Metrics**
```sql
SELECT
  COUNT(CASE WHEN available <= reorder_point THEN 1 END) as low_stock_items,
  COUNT(CASE WHEN available = 0 THEN 1 END) as out_of_stock_items,
  SUM(available * cost) as total_inventory_value
FROM inventory i
JOIN products p ON i.sku = p.sku
```

**Query 4: Returns Metrics**
```sql
SELECT
  COUNT(*) as total_returns,
  COUNT(CASE WHEN status = 'pending_receipt' THEN 1 END) as pending_returns,
  COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_returns
FROM returns
WHERE DATE(created_at) = CURRENT_DATE - INTERVAL '1 day'
```

**Query 5: Backorder Metrics**
```sql
SELECT
  COUNT(*) as total_backorders,
  COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_backorders,
  AVG(EXTRACT(DAY FROM (NOW() - created_at))) as avg_backorder_age_days
FROM backorders
WHERE status = 'pending'
```

#### Node 3: Generate Report (Function Node)
```javascript
// Compile all metrics into HTML report
const orderMetrics = $('Order Metrics').all()[0].json;
const fulfillmentMetrics = $('Fulfillment Metrics').all()[0].json;
const inventoryMetrics = $('Inventory Metrics').all()[0].json;
const returnsMetrics = $('Returns Metrics').all()[0].json;
const backorderMetrics = $('Backorder Metrics').all()[0].json;

const reportDate = new Date(Date.now() - 86400000).toLocaleDateString();

const htmlReport = `
<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; }
    h1 { color: #333; border-bottom: 2px solid #4CAF50; padding-bottom: 10px; }
    h2 { color: #666; margin-top: 30px; }
    .metric-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 15px; margin: 20px 0; }
    .metric-card { background: #f5f5f5; padding: 15px; border-radius: 8px; border-left: 4px solid #4CAF50; }
    .metric-label { font-size: 14px; color: #666; margin-bottom: 5px; }
    .metric-value { font-size: 28px; font-weight: bold; color: #333; }
    .alert { background: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 15px 0; border-radius: 4px; }
    .success { background: #d4edda; border-left: 4px solid #28a745; padding: 15px; margin: 15px 0; border-radius: 4px; }
    table { width: 100%; border-collapse: collapse; margin: 15px 0; }
    th, td { padding: 10px; text-align: left; border-bottom: 1px solid #ddd; }
    th { background: #4CAF50; color: white; }
  </style>
</head>
<body>
  <h1>📊 Daily Operations Report</h1>
  <p><strong>Report Date:</strong> ${reportDate}</p>

  <h2>📦 Order Summary</h2>
  <div class="metric-grid">
    <div class="metric-card">
      <div class="metric-label">Total Orders</div>
      <div class="metric-value">${orderMetrics.total_orders}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Orders Shipped</div>
      <div class="metric-value">${orderMetrics.shipped_orders}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Total Revenue</div>
      <div class="metric-value">$${parseFloat(orderMetrics.total_revenue).toLocaleString()}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Avg Order Value</div>
      <div class="metric-value">$${parseFloat(orderMetrics.avg_order_value).toFixed(2)}</div>
    </div>
  </div>

  <h2>🚚 Fulfillment Performance</h2>
  <div class="metric-grid">
    <div class="metric-card">
      <div class="metric-label">Avg Fulfillment Time</div>
      <div class="metric-value">${fulfillmentMetrics.avg_fulfillment_hours.toFixed(1)}h</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Same-Day Shipments</div>
      <div class="metric-value">${fulfillmentMetrics.same_day_shipments}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Delayed Shipments</div>
      <div class="metric-value">${fulfillmentMetrics.delayed_shipments}</div>
    </div>
  </div>

  ${fulfillmentMetrics.delayed_shipments > 10 ?
    `<div class="alert">⚠️ <strong>Alert:</strong> ${fulfillmentMetrics.delayed_shipments} orders took more than 48 hours to ship. Please investigate.</div>`
    :
    `<div class="success">✅ Fulfillment performance is on track!</div>`
  }

  <h2>📊 Inventory Status</h2>
  <div class="metric-grid">
    <div class="metric-card">
      <div class="metric-label">Low Stock Items</div>
      <div class="metric-value">${inventoryMetrics.low_stock_items}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Out of Stock</div>
      <div class="metric-value">${inventoryMetrics.out_of_stock_items}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Total Inventory Value</div>
      <div class="metric-value">$${parseFloat(inventoryMetrics.total_inventory_value).toLocaleString()}</div>
    </div>
  </div>

  ${inventoryMetrics.out_of_stock_items > 5 ?
    `<div class="alert">⚠️ <strong>Alert:</strong> ${inventoryMetrics.out_of_stock_items} products are out of stock. Check backorders and reorder.</div>`
    : ''
  }

  <h2>↩️ Returns</h2>
  <div class="metric-grid">
    <div class="metric-card">
      <div class="metric-label">Total Returns</div>
      <div class="metric-value">${returnsMetrics.total_returns}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Pending Returns</div>
      <div class="metric-value">${returnsMetrics.pending_returns}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Return Rate</div>
      <div class="metric-value">${((returnsMetrics.total_returns / orderMetrics.total_orders) * 100).toFixed(1)}%</div>
    </div>
  </div>

  <h2>⏳ Backorders</h2>
  <div class="metric-grid">
    <div class="metric-card">
      <div class="metric-label">Total Backorders</div>
      <div class="metric-value">${backorderMetrics.total_backorders}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Pending Backorders</div>
      <div class="metric-value">${backorderMetrics.pending_backorders}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Avg Backorder Age</div>
      <div class="metric-value">${Math.floor(backorderMetrics.avg_backorder_age_days)} days</div>
    </div>
  </div>

  ${backorderMetrics.avg_backorder_age_days > 14 ?
    `<div class="alert">⚠️ <strong>Alert:</strong> Average backorder age is ${Math.floor(backorderMetrics.avg_backorder_age_days)} days. Consider expediting reorders.</div>`
    : ''
  }

  <hr style="margin-top: 40px;">
  <p style="color: #666; font-size: 12px;">This report was automatically generated by n8n workflow automation. Reply with any questions or concerns.</p>
</body>
</html>
`;

return [{
  json: {
    htmlReport: htmlReport,
    reportDate: reportDate,
    metrics: {
      orders: orderMetrics,
      fulfillment: fulfillmentMetrics,
      inventory: inventoryMetrics,
      returns: returnsMetrics,
      backorders: backorderMetrics
    }
  }
}];
```

#### Node 4: Email Report
```json
{
  "node": "Email Report",
  "type": "n8n-nodes-base.emailSend",
  "parameters": {
    "fromEmail": "operations@your-company.com",
    "toEmail": "leadership@your-company.com, warehouse@your-company.com",
    "subject": "📊 Daily Operations Report - {{ $json.reportDate }}",
    "emailFormat": "html",
    "html": "={{ $json.htmlReport }}"
  }
}
```

#### Node 5: Post to Slack (Optional)
```javascript
// Send summary to Slack channel
const metrics = $input.all()[0].json.metrics;

const slackBlocks = {
  text: "Daily Operations Report",
  blocks: [
    {
      type: "header",
      text: {
        type: "plain_text",
        text: "📊 Daily Operations Report"
      }
    },
    {
      type: "section",
      fields: [
        { type: "mrkdwn", text: `*Orders:* ${metrics.orders.total_orders}` },
        { type: "mrkdwn", text: `*Revenue:* $${parseFloat(metrics.orders.total_revenue).toLocaleString()}` },
        { type: "mrkdwn", text: `*Shipped:* ${metrics.orders.shipped_orders}` },
        { type: "mrkdwn", text: `*Avg Fulfillment:* ${metrics.fulfillment.avg_fulfillment_hours.toFixed(1)}h` }
      ]
    },
    {
      type: "section",
      text: {
        type: "mrkdwn",
        text: `⚠️ *Alerts:*\n${metrics.inventory.out_of_stock_items} out of stock items\n${metrics.fulfillment.delayed_shipments} delayed shipments`
      }
    }
  ]
};

return [{ json: slackBlocks }];
```

### Implementation Notes
- Schedule multiple report times for different stakeholders
- Add week-over-week and month-over-month comparisons
- Include charts/graphs using Chart.js or similar
- Create drill-down links to detailed data
- Store historical reports for trending analysis
- Add mobile-friendly responsive design
- Include actionable insights using AI/ML
- Allow customization of metrics per recipient

---

## Implementation Checklist

For each workflow blueprint:

- [ ] Set up required credentials (e-commerce, ERP, carriers)
- [ ] Create database tables (PostgreSQL/MongoDB)
- [ ] Configure webhooks and triggers
- [ ] Test with sample data
- [ ] Implement error handling and retries
- [ ] Add logging and monitoring
- [ ] Document any custom API integrations
- [ ] Set up alerts for failures
- [ ] Create user documentation
- [ ] Schedule regular workflow reviews

---

## Additional Resources

- [n8n Documentation](https://docs.n8n.io)
- [EasyPost API Docs](https://www.easypost.com/docs/api) (Shipping)
- [ERPNext API Docs](https://frappeframework.com/docs/user/en/api)
- [Shopify API Docs](https://shopify.dev/api)
- [WooCommerce REST API](https://woocommerce.github.io/woocommerce-rest-api-docs/)

---

**Document Version**: 1.0
**Last Updated**: 2025-11-13
**Next Review**: 2025-12-13
