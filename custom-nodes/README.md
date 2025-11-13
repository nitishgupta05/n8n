# Custom n8n Nodes for Logistics & Fulfillment

This collection provides comprehensive logistics and fulfillment automation nodes for n8n, enabling you to build sophisticated order management, inventory allocation, and shipping workflows.

## Overview

This package contains 5 custom nodes designed to fill critical gaps in logistics integrations:

### 1. **ShipStation Node** - 3PL Integration
Complete integration with ShipStation's API for order management, shipment creation, rate shopping, and package tracking.

### 2. **EasyPost Node** - Multi-Carrier Shipping Platform
Connect to EasyPost for multi-carrier rate comparison, label generation, address validation, and tracking across 100+ carriers.

### 3. **Multi-Carrier Rate Shopping Node** - Intelligent Rate Comparison
Analyze and compare shipping rates from multiple carriers to automatically select the cheapest, fastest, or best-value option.

### 4. **Inventory Allocation Node** - Smart Inventory Management
Calculate ATP (Available to Promise), check availability, and intelligently allocate inventory across multiple warehouses with configurable business rules.

### 5. **Order Routing Node** - Intelligent Warehouse Selection
Route orders to optimal warehouses using weighted scoring algorithms considering cost, speed, capacity, proximity, and custom business rules.

## Installation

### Method 1: Install as Community Nodes (Recommended)

If you're running n8n in a standard installation:

1. **Navigate to Settings** in your n8n instance
2. Go to **Community Nodes**
3. Click **Install a community node**
4. Enter the path to each node directory or install from npm if published

### Method 2: Manual Installation for Self-Hosted n8n

1. **Copy nodes to your n8n installation:**

```bash
# Navigate to your n8n custom nodes directory
cd ~/.n8n/custom

# Copy all custom nodes
cp -r /home/user/n8n/custom-nodes/* .
```

2. **Install dependencies (if any):**

```bash
cd ~/.n8n/custom
npm install
```

3. **Restart n8n:**

```bash
# If running as service
sudo systemctl restart n8n

# If running directly
# Stop n8n (Ctrl+C) and restart:
n8n start
```

### Method 3: Docker Installation

If you're running n8n in Docker:

1. **Mount the custom nodes directory:**

```yaml
version: '3.8'
services:
  n8n:
    image: n8nio/n8n
    ports:
      - "5678:5678"
    environment:
      - N8N_CUSTOM_EXTENSIONS=/data/custom
    volumes:
      - ~/.n8n:/data
      - ./custom-nodes:/data/custom
```

2. **Restart your Docker container:**

```bash
docker-compose down
docker-compose up -d
```

### Method 4: Development Installation

For development and testing:

1. **Clone or copy to your n8n development environment:**

```bash
# In your n8n monorepo
cd packages/nodes-base/nodes

# Copy each node directory
cp -r /home/user/n8n/custom-nodes/ShipStation .
cp -r /home/user/n8n/custom-nodes/EasyPost .
cp -r /home/user/n8n/custom-nodes/MultiCarrierRateShopping .
cp -r /home/user/n8n/custom-nodes/InventoryAllocation .
cp -r /home/user/n8n/custom-nodes/OrderRouting .

# Copy credentials
cd ../../credentials
cp /home/user/n8n/custom-nodes/ShipStation/credentials/* .
cp /home/user/n8n/custom-nodes/EasyPost/credentials/* .
```

2. **Build n8n:**

```bash
npm run build
```

3. **Start n8n:**

```bash
npm run dev
```

## Quick Start

### Setting Up Credentials

#### ShipStation
1. Go to **Settings** → **Credentials** → **New Credential**
2. Select **ShipStation API**
3. Enter your **API Key** and **API Secret** from ShipStation account settings
4. Click **Save**

#### EasyPost
1. Go to **Settings** → **Credentials** → **New Credential**
2. Select **EasyPost API**
3. Enter your **API Key** (test or production)
4. Select **Environment** (test or production)
5. Click **Save**

### Example Workflows

#### 1. Complete Order Fulfillment Flow

```
Shopify Trigger (New Order)
  → Get Customer Location
  → Query Inventory Database (All Warehouses)
  → Inventory Allocation (Check Availability)
  → IF Sufficient Inventory
      → Order Routing (Route Order - Weighted Score)
      → Inventory Allocation (Allocate Order)
      → EasyPost (Create Shipment - Get Rates)
      → Multi-Carrier Rate Shopping (Find Cheapest)
      → EasyPost (Buy Label)
      → Update Database (Reserve Inventory)
      → Generate Pick List
      → Send Confirmation Email
  → ELSE
      → Send Backorder Notification
```

#### 2. Rate Shopping and Label Generation

```
New Order
  → EasyPost (Create Shipment)
  → Multi-Carrier Rate Shopping (Compare All)
  → IF Customer = Premium
      → Filter (Max 2-day delivery)
      → Multi-Carrier Rate Shopping (Find Fastest)
  → ELSE
      → Multi-Carrier Rate Shopping (Find Cheapest)
  → EasyPost (Buy Label with selected rate)
  → Email Label to Warehouse
```

#### 3. Multi-Warehouse Inventory Optimization

```
Large Order (Quantity > Available at Single Location)
  → Get All Warehouse Inventory
  → Inventory Allocation (Multi-Warehouse Split)
  → FOR EACH Allocation
      → Order Routing (Score Warehouses for Destination)
      → Create Partial Shipment
      → ShipStation (Generate Label)
  → Send Split Shipment Notification
```

#### 4. Smart Fulfillment with Business Rules

```
New Order
  → Extract Product SKUs
  → Check Special Requirements (Cold Storage, Hazmat, etc.)
  → Get Qualified Warehouses
  → Order Routing (Apply Rules - Required Capabilities)
  → Inventory Allocation (Allocate with Safety Stock)
  → Get Shipping Quotes
  → Multi-Carrier Rate Shopping (Filter by SLA)
  → Select Carrier & Warehouse
  → Create Shipment
```

## Node Reference

### ShipStation Node
- **Resources**: Orders, Shipments, Stores
- **Operations**: Create Order, Get Order, Create Shipment, Get Rates, Generate Label, Track Package
- **Use Cases**: 3PL order management, label generation, tracking
- **Documentation**: [ShipStation/README.md](./ShipStation/README.md)

### EasyPost Node
- **Resources**: Shipments, Trackers, Addresses
- **Operations**: Create Shipment, Buy Label, Validate Address, Track Package
- **Use Cases**: Multi-carrier rate shopping, address validation, tracking
- **Documentation**: [EasyPost/README.md](./EasyPost/README.md)

### Multi-Carrier Rate Shopping Node
- **Operations**: Find Cheapest, Find Fastest, Compare All, Filter and Sort
- **Features**: Rate comparison, value scoring, custom filters
- **Use Cases**: Cost optimization, SLA compliance, shipping strategy
- **Documentation**: [MultiCarrierRateShopping/README.md](./MultiCarrierRateShopping/README.md)

### Inventory Allocation Node
- **Operations**: Calculate ATP, Check Availability, Allocate Order, Multi-Warehouse Split
- **Strategies**: FIFO, Nearest, Largest First, Balanced, Priority
- **Use Cases**: Inventory management, order promising, fulfillment optimization
- **Documentation**: [InventoryAllocation/README.md](./InventoryAllocation/README.md)

### Order Routing Node
- **Operations**: Route Order, Score Warehouses, Apply Rules
- **Strategies**: Lowest Cost, Fastest Delivery, Nearest Location, Weighted Score
- **Use Cases**: Warehouse selection, load balancing, fulfillment optimization
- **Documentation**: [OrderRouting/README.md](./OrderRouting/README.md)

## Architecture & Design Patterns

### Data Flow
All nodes follow n8n's standard data flow patterns:
- Input: JSON data from previous nodes
- Processing: Business logic and API calls
- Output: Structured JSON for downstream nodes

### Error Handling
Each node implements robust error handling:
- Continue on fail option for batch processing
- Detailed error messages with context
- Graceful degradation for partial failures

### Credential Management
Secure credential handling following n8n best practices:
- Encrypted credential storage
- Credential testing before execution
- Support for test/production environments

## Best Practices

### 1. Workflow Organization

**Separate Concerns:**
- Use IF nodes to branch based on business logic
- Keep workflows modular and reusable
- Use sub-workflows for complex operations

**Example Structure:**
```
Main Workflow: Order Processing
  → Sub-workflow: Inventory Check
  → Sub-workflow: Warehouse Selection
  → Sub-workflow: Shipping Label Generation
  → Sub-workflow: Notification
```

### 2. Performance Optimization

**Batch Processing:**
```
Cron Trigger (Every 5 minutes)
  → Get Pending Orders (Batch)
  → FOR EACH Order
      → Process Order
```

**Caching:**
```
Cache Node
  → Get Warehouse Data (TTL: 15 minutes)
  → Use Cached Data for Multiple Orders
```

**Parallel Execution:**
```
Order Split Node
  → Branch 1: Check Inventory
  → Branch 2: Get Shipping Rates
  → Branch 3: Validate Address
  → Merge Results
```

### 3. Data Validation

Always validate input data:
```
Validate Node
  → Check required fields exist
  → Verify data types
  → IF Invalid
      → Log Error
      → Send Alert
  → ELSE
      → Continue Processing
```

### 4. Monitoring & Logging

Implement comprehensive logging:
```
After Critical Operations
  → Log Node
      → Timestamp
      → Operation
      → Result
      → Execution Time
  → Store in Database/Log Service
```

### 5. Testing

Test workflows thoroughly:
- Use test API credentials
- Create test orders with various scenarios
- Validate edge cases (no inventory, invalid addresses, etc.)
- Monitor execution times

## Troubleshooting

### Nodes Not Appearing in n8n

**Problem**: Custom nodes don't show up after installation

**Solutions**:
1. Check node file naming: `NodeName.node.ts`
2. Verify credentials file naming: `ApiName.credentials.ts`
3. Restart n8n completely
4. Check n8n logs for loading errors: `~/.n8n/logs/`
5. Ensure proper file permissions

### API Credential Errors

**Problem**: "Invalid credentials" errors

**Solutions**:
1. Verify API keys in ShipStation/EasyPost dashboards
2. Check environment (test vs. production)
3. Test credentials using the "Test" button
4. Ensure API keys have proper permissions
5. Check for IP restrictions in API settings

### Workflow Execution Errors

**Problem**: Workflows fail during execution

**Solutions**:
1. Enable "Continue on Fail" for batch processing
2. Add error handling nodes (IF node checking for errors)
3. Check input data format matches expected structure
4. Review execution logs for specific error messages
5. Test with simplified workflow first

### Rate Limiting

**Problem**: API rate limit errors

**Solutions**:
1. Implement delay nodes between API calls
2. Batch operations where possible
3. Cache API responses
4. Use webhooks instead of polling
5. Upgrade API plan if needed

## Advanced Configuration

### Custom Scoring Algorithms

You can extend the nodes with custom JavaScript:

```javascript
// In Function node before Order Routing
const warehouses = $input.item.json.warehouses;

// Add custom scoring factors
const scoredWarehouses = warehouses.map(wh => {
  // Custom business logic
  const performanceScore = getHistoricalPerformance(wh.id);
  const weatherScore = getWeatherRisk(wh.location);

  return {
    ...wh,
    customScore: (performanceScore * 0.6) + (weatherScore * 0.4)
  };
});

return { warehouses: scoredWarehouses };
```

### Dynamic Weight Calculation

```javascript
// Adjust routing weights based on time of day
const hour = new Date().getHours();
const isPeakHours = (hour >= 9 && hour <= 17);

return {
  scoringWeights: {
    costWeight: isPeakHours ? 20 : 40,
    speedWeight: isPeakHours ? 50 : 20,
    capacityWeight: 15,
    priorityWeight: 15
  }
};
```

### Integration with External Systems

**Webhook-based Updates:**
```
Webhook Trigger (Inventory Update)
  → Update Database
  → Recalculate ATP
  → Trigger Backorder Processing
```

**Database Integration:**
```
Query Database (Warehouse Inventory)
  → Transform to Node Format
  → Inventory Allocation
  → Update Database (Reservations)
```

## Support & Contributing

### Getting Help
- Check individual node README files for detailed documentation
- Review example workflows in this guide
- Check n8n community forums
- Review API documentation for ShipStation and EasyPost

### Reporting Issues
When reporting issues, include:
1. n8n version
2. Node version
3. Input data (sanitized)
4. Error message
5. Workflow configuration

### Contributing
Contributions are welcome! To contribute:
1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## Version History

### v1.0.0 (Initial Release)
- ShipStation Node: Full integration with orders, shipments, and tracking
- EasyPost Node: Multi-carrier platform integration
- Multi-Carrier Rate Shopping: Intelligent rate comparison
- Inventory Allocation: ATP calculation and multi-warehouse allocation
- Order Routing: Weighted scoring and rule-based routing

## License

These custom nodes are provided as-is for use with n8n. Please review individual API provider terms of service for ShipStation and EasyPost.

## Additional Resources

### API Documentation
- **ShipStation API**: https://www.shipstation.com/docs/api/
- **EasyPost API**: https://www.easypost.com/docs/api
- **n8n Documentation**: https://docs.n8n.io/

### Related n8n Nodes
- **HTTP Request**: For custom API integrations
- **Shopify**: E-commerce platform integration
- **WooCommerce**: E-commerce platform integration
- **MySQL/PostgreSQL**: Database operations
- **Function**: Custom JavaScript logic
- **IF**: Conditional routing
- **Switch**: Multi-condition routing

### Logistics Resources
- **Shipping Zone Calculators**: USPS, FedEx, UPS zone maps
- **ATP Calculation**: Industry best practices
- **Warehouse Management**: Fulfillment optimization guides
- **Order Routing**: Supply chain optimization strategies

## Icons

All nodes require SVG icons. Here are descriptions for creating them:

- **ShipStation**: Blue shipping box or ship icon
- **EasyPost**: Green envelope or shipping label icon
- **Multi-Carrier Rate Shopping**: Three colored bars representing rate comparison
- **Inventory Allocation**: Warehouse with boxes and allocation arrows
- **Order Routing**: Network diagram with warehouse nodes and routing paths

You can create these icons using design tools like Figma, Illustrator, or online SVG editors. Recommended size: 60x60px with transparent background.

## Conclusion

These custom nodes provide a comprehensive solution for logistics and fulfillment automation in n8n. By combining them with existing n8n nodes and your business systems, you can build sophisticated, automated fulfillment workflows that optimize costs, speed, and customer satisfaction.

Start with simple workflows and gradually add complexity as you become familiar with each node's capabilities. The modular design allows you to mix and match nodes based on your specific requirements.

Happy automating! 🚀📦
