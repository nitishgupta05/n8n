# n8n Logistics Workflows

Production-ready n8n workflows for comprehensive logistics and order management automation.

## 📋 Overview

This collection includes four complete workflows designed to handle the entire logistics lifecycle:

1. **Multi-Channel Order Ingestion** - Unified order intake from Shopify and WooCommerce
2. **Intelligent Order Routing** - Smart warehouse selection with scoring algorithm
3. **Real-Time Inventory Sync** - Automated inventory synchronization across platforms
4. **Return Authorization (RMA)** - Automated return request processing with validation

## 🚀 Quick Start

### Prerequisites

Before importing these workflows, ensure you have:

- n8n instance (self-hosted or cloud)
- Admin access to your n8n installation
- API credentials for the services you'll integrate:
  - Shopify (Access Token or OAuth2)
  - WooCommerce (API credentials)
  - Your OMS/WMS API endpoints
  - Slack workspace (for notifications)
  - Gmail account (for customer emails)
  - Redis instance (for caching/queuing)
  - ShipEngine account (for return labels)

### Installation

#### Method 1: Import via n8n UI

1. **Open n8n** and navigate to your workflows dashboard
2. **Click** the "Add Workflow" button (+ icon)
3. **Click** the "Import from File" option (three dots menu → Import from File)
4. **Select** one of the workflow JSON files from this directory
5. **Repeat** for each workflow you want to import

#### Method 2: Import via API

```bash
# Replace YOUR_N8N_URL and YOUR_API_KEY with your values
curl -X POST https://YOUR_N8N_URL/api/v1/workflows \
  -H "X-N8N-API-KEY: YOUR_API_KEY" \
  -H "Content-Type: application/json" \
  -d @1_multi_channel_order_ingestion.json
```

#### Method 3: Copy-Paste Import

1. **Open** the JSON file in a text editor
2. **Copy** the entire contents
3. **In n8n**, click "+ Add Workflow"
4. **Click** the three dots menu → Import from File → Paste
5. **Paste** the JSON content and click Import

## 📦 Workflow Details

### 1. Multi-Channel Order Ingestion

**File:** `1_multi_channel_order_ingestion.json`

**Purpose:** Automatically receives and normalizes orders from multiple ecommerce platforms.

**Features:**
- Real-time webhook triggers for Shopify and WooCommerce
- Intelligent data normalization across platforms
- Order validation (email, line items, shipping address)
- OMS integration for centralized order management
- Error handling with Redis-based failure logging
- Slack notifications for success/failure tracking

**Setup Steps:**

1. **Configure Shopify Credentials:**
   - Go to "Credentials" → "New Credential"
   - Select "Shopify Access Token API" or "Shopify OAuth2 API"
   - Enter your Shopify store URL and credentials
   - Save as "Shopify Account"

2. **Configure WooCommerce Credentials:**
   - Create new "WooCommerce API" credential
   - Enter your WooCommerce store URL
   - Add Consumer Key and Consumer Secret
   - Save as "WooCommerce Account"

3. **Update OMS API Endpoint:**
   - Open the "Send to OMS" node
   - Replace `https://your-oms-api.com/api/orders` with your actual OMS endpoint
   - Configure authentication (API key, OAuth, etc.)

4. **Configure Redis:**
   - Add Redis credentials pointing to your Redis instance
   - Used for logging failed orders for retry processing

5. **Configure Slack:**
   - Add Slack API credentials
   - Set the channel name (default: "logistics-orders")

6. **Activate Workflow:**
   - Click "Active" toggle to enable
   - Test by creating a test order in Shopify or WooCommerce

**Expected Data Flow:**
```
Order Created (Shopify/WooCommerce)
  → Webhook Trigger
  → Merge Orders
  → Normalize Data (unified format)
  → Validate Order
  → Send to OMS
  → Success Response / Error Logging
  → Slack Notification
```

### 2. Intelligent Order Routing

**File:** `2_intelligent_order_routing.json`

**Purpose:** Automatically routes orders to the optimal warehouse using intelligent scoring.

**Features:**
- Multi-factor warehouse scoring algorithm:
  - Inventory availability (40% weight)
  - Distance to customer (30% weight)
  - Warehouse capacity (15% weight)
  - Shipping zone match (10% weight)
  - Performance metrics (5% weight)
- Automatic inventory reservation
- Backorder handling for unfulfillable orders
- Real-time notifications for routing failures

**Setup Steps:**

1. **Configure Webhook Trigger:**
   - The workflow exposes a webhook at `/route-order`
   - Note the webhook URL after activation
   - Configure your OMS to call this webhook after order creation

2. **Update Warehouse API:**
   - Open "Fetch Warehouse Data" node
   - Replace `https://your-inventory-api.com/api/warehouses`
   - Ensure API returns warehouse data with:
     - `id`, `name`, `location` (lat/lon)
     - `inventory` array with SKU and quantity
     - `currentOrders`, `maxCapacity`
     - `zone`, `shippingZones`
     - `metrics` (avgFulfillmentTime, accuracy)

3. **Configure Geocoding (Optional):**
   - If your addresses don't have lat/lon coordinates
   - Add a geocoding node before "Calculate Warehouse Scores"
   - Use Google Maps API or similar service

4. **Update OMS Endpoints:**
   - "Assign to Warehouse" node: Update assignment endpoint
   - "Create Backorder" node: Update backorder endpoint

5. **Test the Algorithm:**
   - Send a test webhook request:
   ```bash
   curl -X POST https://your-n8n.com/webhook/route-order \
     -H "Content-Type: application/json" \
     -d '{
       "orderId": "12345",
       "orderNumber": "ORD-001",
       "lineItems": [
         {"sku": "PROD-001", "quantity": 2, "productId": "123"}
       ],
       "shippingAddress": {
         "city": "Los Angeles",
         "province": "CA",
         "country": "United States",
         "countryCode": "US",
         "zip": "90001",
         "latitude": 34.0522,
         "longitude": -118.2437
       }
     }'
   ```

**Scoring Algorithm Details:**

The workflow calculates a score (0-10) for each warehouse:

- **Inventory (40%)**: Higher scores for warehouses with healthy stock levels
- **Distance (30%)**: Closer warehouses score higher (uses Haversine formula)
- **Capacity (15%)**: Lower utilization = higher score
- **Zone (10%)**: Bonus for same-country warehouses
- **Performance (5%)**: Based on fulfillment speed and accuracy

Best-scoring warehouse is selected, with alternatives provided.

### 3. Real-Time Inventory Sync

**File:** `3_inventory_sync.json`

**Purpose:** Automatically synchronizes inventory levels from WMS to ecommerce platforms.

**Features:**
- Scheduled sync every 15 minutes (configurable)
- Manual trigger via webhook
- Intelligent quantity calculation (total - reserved - damaged - safety stock)
- Parallel updates to Shopify and WooCommerce
- Automatic purchase order generation for low stock
- Comprehensive sync reporting
- Error tracking and alerting

**Setup Steps:**

1. **Configure Schedule:**
   - Default: Every 15 minutes
   - To change: Open "Schedule Every 15 Minutes" node
   - Adjust interval as needed (recommendations: 5-30 minutes)

2. **Update WMS API:**
   - Open "Fetch WMS Inventory" node
   - Replace `https://your-wms-api.com/api/inventory/snapshot`
   - Ensure WMS returns:
     - `sku`, `productId`, `variantId`
     - `quantity`, `reserved`, `inTransit`, `damaged`, `safetyStock`
     - `warehouseId`, `warehouseName`
     - `shopifyInventoryItemId`, `woocommerceProductId`

3. **Configure Shopify OAuth2:**
   - Required scopes: `write_inventory`, `read_products`
   - Open "Update Shopify Inventory" node
   - Verify credential mapping

4. **Configure WooCommerce:**
   - Ensure write permissions for products
   - Open "Update WooCommerce Inventory" node
   - Verify credential mapping

5. **Set Up Procurement Integration (Optional):**
   - Open "Auto-Generate PO" node
   - Update procurement API endpoint
   - Configure auto-PO thresholds in "Check Stock Levels" node

6. **Configure Notifications:**
   - Success summaries → `logistics-inventory` channel
   - Error alerts → `logistics-alerts` channel

7. **Test the Sync:**
   - Trigger manually via webhook:
   ```bash
   curl -X POST https://your-n8n.com/webhook/inventory-sync
   ```
   - Monitor execution in n8n UI
   - Check Slack for summary

**Data Transformation:**

The workflow transforms WMS data into a unified format:

```javascript
{
  sku: "PROD-001",
  quantities: {
    total: 100,
    available: 75,      // total - reserved - damaged - safety
    reserved: 15,
    inTransit: 20,
    damaged: 5,
    safetyStock: 5
  },
  inventoryStatus: "in_stock" | "low_stock" | "out_of_stock" | "backordered",
  warehouse: { id, name, location }
}
```

**Best Practices:**

- Start with 30-minute intervals, decrease as needed
- Monitor Redis cache size if using
- Set safety stock levels appropriately
- Review auto-PO settings before enabling

### 4. Return Authorization (RMA) Workflow

**File:** `4_return_authorization_rma.json`

**Purpose:** Automates the entire return authorization process from request to approval.

**Features:**
- Automated return eligibility validation
- Configurable return policies:
  - Standard: 30 days
  - Extended: 60 days for defects/wrong items
- Auto-approval for qualified returns
- Manual review queue for complex cases
- Automated return label generation (ShipEngine)
- Professional email communications
- Rejection handling with clear explanations

**Setup Steps:**

1. **Configure Return Policy:**
   - Open "Validate Return Eligibility" node
   - Adjust these constants in the code:
   ```javascript
   const RETURN_WINDOW_DAYS = 30;              // Standard return window
   const EXTENDED_WINDOW_DAYS = 60;            // For defects/errors
   const AUTO_APPROVE_VALUE_THRESHOLD = 100;   // Auto-approve under this $
   const EXTENDED_RETURN_REASONS = ['defective', 'wrong_item', 'damaged'];
   const AUTO_APPROVE_REASONS = ['defective', 'wrong_item', 'damaged', 'not_as_described'];
   ```

2. **Update OMS Endpoints:**
   - "Fetch Original Order": GET order details
   - "Create Approved RMA": POST approved returns
   - "Queue for Manual Review": POST pending returns

3. **Configure ShipEngine:**
   - Sign up at shipengine.com
   - Create API credential in n8n
   - Open "Generate Return Label" node
   - Update return address (your warehouse)
   - Configure default shipping service

4. **Set Up Email Templates:**
   - Three templates included:
     - Approval email (with label)
     - Manual review acknowledgment
     - Rejection email
   - Customize HTML templates in respective nodes
   - Update sender address
   - Add your logo/branding

5. **Configure Gmail:**
   - Use OAuth2 for better deliverability
   - Required scopes: `gmail.send`
   - Alternative: Use SendGrid or similar

6. **Test Return Request:**
   ```bash
   curl -X POST https://your-n8n.com/webhook/return-request \
     -H "Content-Type: application/json" \
     -d '{
       "orderId": "12345",
       "reason": "defective",
       "comment": "Item arrived damaged",
       "items": [
         {
           "lineItemId": "item-1",
           "sku": "PROD-001",
           "quantity": 1,
           "condition": "damaged"
         }
       ]
     }'
   ```

**Return Flow Decision Tree:**

```
Return Request Received
  ↓
Fetch Original Order
  ↓
Validate Eligibility
  ↓
├─ NOT ELIGIBLE → Send Rejection Email
  ↓
├─ ELIGIBLE + AUTO-APPROVE CONDITIONS
│   ↓
│   Create Approved RMA
│   Generate Return Label
│   Send Approval Email (with label)
  ↓
└─ ELIGIBLE + MANUAL REVIEW NEEDED
    ↓
    Queue for Review
    Notify Team (Slack)
    Send Acknowledgment Email
```

**Auto-Approval Triggers:**

1. Return reason is: defective, wrong_item, damaged, not_as_described
2. OR return value is under $100 (configurable)
3. AND order is within return window
4. AND order is paid and fulfilled

**Customization Tips:**

- Adjust auto-approval threshold based on your risk tolerance
- Add additional validation checks (e.g., customer return history)
- Integrate with fraud detection service
- Add RMA number to your OMS/ERP system
- Track return reasons for product quality insights

## 🔧 Configuration Guide

### Required Credentials

Create these credentials in n8n before activating workflows:

| Credential Name | Type | Used In | Notes |
|----------------|------|---------|-------|
| Shopify Account | Shopify Access Token / OAuth2 | Orders, Inventory | Needs read_orders, write_inventory scopes |
| WooCommerce Account | WooCommerce API | Orders, Inventory | Consumer Key + Secret |
| OMS API Key | HTTP Header Auth | All workflows | Your Order Management System |
| Inventory API Key | HTTP Header Auth | Routing, Inventory | Warehouse/Inventory API |
| Slack Workspace | Slack API | All workflows | For notifications |
| Redis Cache | Redis | Orders, Inventory | For caching and queues |
| Gmail Account | Gmail OAuth2 | RMA | For customer emails |
| ShipEngine API Key | HTTP Header Auth | RMA | For return labels |
| Procurement API Key | HTTP Header Auth | Inventory | For auto-PO generation |

### API Endpoint Mapping

Update these endpoints in the workflows:

| Endpoint | Workflow | Node Name | Purpose |
|----------|----------|-----------|---------|
| `POST /api/orders` | Order Ingestion | Send to OMS | Create new order |
| `GET /api/warehouses` | Order Routing | Fetch Warehouse Data | Get warehouse list |
| `POST /api/orders/:id/assign-warehouse` | Order Routing | Assign to Warehouse | Assign order |
| `POST /api/warehouses/:id/reserve` | Order Routing | Reserve Inventory | Reserve stock |
| `POST /api/orders/:id/backorder` | Order Routing | Create Backorder | Create backorder |
| `GET /api/inventory/snapshot` | Inventory Sync | Fetch WMS Inventory | Get all inventory |
| `GET /api/orders/:id` | RMA | Fetch Original Order | Get order details |
| `POST /api/returns` | RMA | Create Approved RMA | Create RMA record |
| `POST /api/returns/pending-review` | RMA | Queue for Manual Review | Queue for review |

### Environment-Specific Settings

For different environments (dev/staging/prod):

1. **Use n8n Environment Variables:**
   - Set environment-specific API URLs
   - Reference in nodes: `{{ $env.OMS_API_URL }}`

2. **Tag Workflows:**
   - All workflows are tagged with "logistics"
   - Add environment tags: "production", "staging", etc.

3. **Separate Credentials:**
   - Create separate credentials per environment
   - Name them clearly: "Shopify - Production", "Shopify - Staging"

## 🧪 Testing

### Test Data

Sample test payloads are included for each workflow:

**Order Ingestion Test (Shopify Order):**
```json
{
  "id": 12345678,
  "order_number": 1001,
  "created_at": "2024-01-15T10:30:00Z",
  "customer": {
    "id": 123,
    "email": "customer@example.com",
    "first_name": "John",
    "last_name": "Doe",
    "phone": "+1-555-0100"
  },
  "shipping_address": {
    "first_name": "John",
    "last_name": "Doe",
    "address1": "123 Main St",
    "city": "Los Angeles",
    "province": "California",
    "province_code": "CA",
    "country": "United States",
    "country_code": "US",
    "zip": "90001"
  },
  "line_items": [
    {
      "id": 1,
      "product_id": 100,
      "variant_id": 200,
      "sku": "PROD-001",
      "name": "Test Product",
      "quantity": 2,
      "price": "29.99"
    }
  ],
  "total_price": "59.98",
  "currency": "USD",
  "financial_status": "paid",
  "fulfillment_status": "unfulfilled"
}
```

### Testing Checklist

- [ ] Order Ingestion: Create test orders in Shopify/WooCommerce
- [ ] Order Routing: Send webhook with test order data
- [ ] Inventory Sync: Trigger manual sync via webhook
- [ ] RMA: Submit test return request
- [ ] Verify Slack notifications are sent
- [ ] Check email delivery (approval, rejection, review)
- [ ] Confirm data appears in OMS/WMS
- [ ] Test error handling (invalid data, API failures)
- [ ] Verify webhook responses are correct
- [ ] Monitor execution times

### Debugging

Enable detailed logging:

1. **Execution Log:**
   - Click on any workflow execution
   - View step-by-step data flow
   - Check node outputs

2. **Error Handling:**
   - All HTTP nodes have `continueOnFail: true` where appropriate
   - Errors are logged and reported
   - Check Slack alerts for issues

3. **Common Issues:**
   - **401/403 Errors**: Check API credentials
   - **Timeout Errors**: Increase timeout in node settings
   - **Data Mapping Errors**: Verify JSON structure matches expected format
   - **Webhook Not Triggering**: Ensure workflow is active and webhook URL is correct

## 📊 Monitoring & Analytics

### Key Metrics to Track

1. **Order Ingestion:**
   - Orders processed per hour
   - Success rate (successful vs failed)
   - Average processing time
   - Validation failure reasons

2. **Order Routing:**
   - Average routing score
   - Warehouse utilization distribution
   - Backorder rate
   - Routing decision time

3. **Inventory Sync:**
   - Sync success rate
   - Items updated per sync
   - Sync duration
   - Out-of-sync errors

4. **RMA:**
   - Auto-approval rate
   - Manual review queue length
   - Average approval time
   - Top return reasons

### Setting Up Monitoring

1. **n8n Built-in Metrics:**
   - Dashboard shows execution count and success rate
   - Set up execution retention

2. **External Monitoring:**
   - Use n8n webhook node to send metrics to analytics platform
   - Integrate with Datadog, Grafana, or similar
   - Add metrics collection nodes to workflows

3. **Alerts:**
   - Configure Slack alerts for:
     - Error rate > 10%
     - Workflow execution failures
     - API endpoint downtime
     - Long-running executions (> 5 minutes)

## 🔄 Workflow Maintenance

### Regular Maintenance Tasks

**Weekly:**
- Review error logs in Slack
- Check manual review queue in RMA workflow
- Verify inventory sync accuracy

**Monthly:**
- Audit credential expirations
- Review and update return policy parameters
- Analyze routing algorithm performance
- Check webhook endpoint health

**Quarterly:**
- Update node versions
- Review and optimize code nodes
- Audit security settings
- Performance testing with production load

### Updating Workflows

When modifying workflows:

1. **Export Current Version:**
   ```bash
   # Backup before changes
   cp 1_multi_channel_order_ingestion.json 1_multi_channel_order_ingestion.backup.json
   ```

2. **Test in Staging:**
   - Import to staging environment
   - Run through test scenarios
   - Verify integrations

3. **Version Control:**
   - Keep workflow JSONs in git
   - Use descriptive commit messages
   - Tag releases: `v1.0.0`, `v1.1.0`

4. **Deployment:**
   - Schedule during low-traffic periods
   - Monitor first few executions closely
   - Have rollback plan ready

## 🛡️ Security Best Practices

1. **Credentials:**
   - Never hardcode API keys in workflows
   - Use n8n credential system
   - Rotate credentials regularly
   - Use OAuth2 when available

2. **Webhook Security:**
   - Enable webhook authentication
   - Use HTTPS only
   - Validate incoming data
   - Implement rate limiting

3. **Data Privacy:**
   - Minimize PII logging
   - Encrypt sensitive data at rest
   - Comply with GDPR/CCPA
   - Set appropriate data retention policies

4. **Access Control:**
   - Limit who can edit workflows
   - Use separate credentials per team
   - Audit workflow changes
   - Enable 2FA for n8n access

## 📚 Additional Resources

### n8n Documentation
- [Official n8n Docs](https://docs.n8n.io/)
- [Node Reference](https://docs.n8n.io/integrations/builtin/)
- [Expressions](https://docs.n8n.io/code-examples/expressions/)
- [Error Handling](https://docs.n8n.io/workflows/error-handling/)

### Integration Docs
- [Shopify API](https://shopify.dev/api)
- [WooCommerce REST API](https://woocommerce.github.io/woocommerce-rest-api-docs/)
- [ShipEngine API](https://www.shipengine.com/docs/)
- [Slack API](https://api.slack.com/)

### Community
- [n8n Community Forum](https://community.n8n.io/)
- [n8n GitHub](https://github.com/n8n-io/n8n)
- [Workflow Templates](https://n8n.io/workflows)

## 🤝 Support & Contributions

### Getting Help

1. **Check the sticky notes** in each workflow for quick reference
2. **Review execution logs** for detailed error messages
3. **Search n8n community** for similar issues
4. **Contact your team's n8n administrator**

### Customization

These workflows are designed to be customized for your specific needs:

- **Modify scoring algorithms** in order routing
- **Adjust return policies** in RMA workflow
- **Add custom validation rules** in order ingestion
- **Integrate additional platforms** (Amazon, eBay, etc.)
- **Add custom notifications** (Teams, Discord, PagerDuty)

### Contributing

If you improve these workflows:

1. Document your changes
2. Test thoroughly
3. Share with the team
4. Consider contributing back to the community

## 📄 License

These workflows are provided as-is for use in your n8n instance. Feel free to modify and distribute within your organization.

## 🎯 Quick Reference

### Workflow Activation Checklist

Before activating any workflow:

- [ ] All credentials configured
- [ ] API endpoints updated
- [ ] Webhook URLs noted
- [ ] Slack channels created
- [ ] Email templates customized
- [ ] Test execution successful
- [ ] Error handling verified
- [ ] Team notified
- [ ] Documentation reviewed
- [ ] Monitoring set up

### Important URLs

After activation, note these webhook URLs:

- **Order Routing:** `https://your-n8n.com/webhook/route-order`
- **Inventory Sync:** `https://your-n8n.com/webhook/inventory-sync`
- **Return Request:** `https://your-n8n.com/webhook/return-request`

---

**Version:** 1.0.0
**Last Updated:** 2025-01-15
**Maintained By:** Your Logistics Team

For questions or issues, contact your n8n administrator or logistics team lead.
