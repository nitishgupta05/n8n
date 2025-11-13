# OMS/WMS Database Schema Summary

## Quick Overview

This comprehensive PostgreSQL database schema provides a complete foundation for Order Management System (OMS) and Warehouse Management System (WMS) operations, optimized for n8n workflow integration.

## Schema Statistics

- **11 Core Tables**: Fully normalized with proper relationships
- **20+ Status Enums**: Type-safe status management
- **100+ Indexes**: Optimized for common query patterns
- **15+ Triggers**: Automated calculations and updates
- **10+ Views**: Pre-built reporting and metrics
- **JSONB Columns**: Flexible data structures for addresses, metadata, and custom fields
- **Full Audit Trail**: Complete transaction history for compliance

## Database Tables

### 1. **warehouses** (001_create_warehouses.sql)
Multi-warehouse and fulfillment center management.

**Key Capabilities**:
- Multiple warehouse types (fulfillment center, distribution center, 3PL, returns center)
- JSONB address with coordinates for distance calculations
- Operating hours and capacity tracking
- Shipping method configuration
- n8n webhook integration

**Record Structure**:
```
Columns: 22 | Indexes: 9 | JSONB Fields: 7
Primary Key: UUID | Unique: code
```

**Use Cases**:
- Inventory allocation across locations
- Shipping origin selection
- Returns center routing
- 3PL partner management

---

### 2. **customers** (002_create_customers.sql)
Comprehensive customer master data for all customer types.

**Key Capabilities**:
- Multiple customer types (retail, wholesale, B2B, distributor)
- Default and saved addresses in JSONB
- Loyalty program and rewards tracking
- Lifetime value calculations
- Risk and fraud scoring
- Payment terms and credit limits

**Record Structure**:
```
Columns: 41 | Indexes: 17 | JSONB Fields: 8
Primary Key: UUID | Unique: customer_number, email
```

**Calculated Fields**:
- lifetime_value
- average_order_value
- total_orders
- total_spent

---

### 3. **products** (003_create_products.sql)
Product master data supporting all product types.

**Key Capabilities**:
- Multiple product types (physical, digital, service, bundle, kit, subscription)
- Multi-identifier support (SKU, UPC, EAN, ASIN, GTIN)
- Volume-based pricing tiers
- Product variants and options
- Dimensions and weight for shipping
- Inventory management settings
- Digital product delivery
- Bundle/kit composition
- Lot and serial tracking options

**Record Structure**:
```
Columns: 68 | Indexes: 25 | JSONB Fields: 14
Primary Key: UUID | Unique: sku, slug
```

**Special Features**:
- Full-text search on name, description, brand, SKU
- Variant hierarchy (parent/child products)
- Subscription configuration
- Restrictions (age, hazmat, geographic)

---

### 4. **orders** (004_create_orders.sql)
Master order table with comprehensive status tracking.

**Key Capabilities**:
- Multiple order types (standard, wholesale, subscription, dropship, etc.)
- Triple status tracking (order, fulfillment, payment)
- JSONB addresses for billing and shipping
- Discount and promotion tracking
- Tax calculation breakdown
- Fraud detection and risk scoring
- B2B features (PO number, payment terms)
- n8n workflow state management
- Version tracking for optimistic locking

**Record Structure**:
```
Columns: 71 | Indexes: 30 | JSONB Fields: 12
Primary Key: UUID | Unique: order_number
```

**Status Enums**:
- order_status (14 values)
- fulfillment_status (5 values)
- payment_status (8 values)

**Automated Features**:
- Auto-increment version on update
- Automatic total calculations from order items

---

### 5. **order_items** (005_create_order_items.sql)
Detailed line items for orders.

**Key Capabilities**:
- Quantity tracking (ordered, shipped, returned, refunded, cancelled)
- Lot and serial number tracking
- Warehouse and bin location
- Bundle component handling
- Personalization and customization options
- Digital product delivery tracking
- Individual item status tracking

**Record Structure**:
```
Columns: 48 | Indexes: 15 | JSONB Fields: 7
Primary Key: UUID | Foreign Keys: order_id, product_id, warehouse_id
```

**Automated Features**:
- Triggers update parent order totals
- Quantity validation constraints
- Bundle component relationships

---

### 6. **inventory** (006_create_inventory.sql)
Multi-warehouse inventory tracking with advanced features.

**Key Capabilities**:
- Multiple quantity types (on_hand, available, reserved, allocated, on_order)
- Multi-bin location tracking
- Lot/batch and serial number tracking
- Reorder point and safety stock management
- ABC classification and velocity tracking
- Cycle count scheduling
- Expiration date tracking
- Cost tracking (FIFO, LIFO, WAC support)
- Quality control and inspection

**Record Structure**:
```
Columns: 44 | Indexes: 23 | JSONB Fields: 7
Primary Key: UUID | Unique: product_id + warehouse_id + lot + batch
```

**Calculated Fields**:
- quantity_committed (reserved + allocated)
- total_value (quantity * cost)
- is_below_reorder_point
- is_out_of_stock

**Automated Features**:
- Auto-calculate available quantity
- Auto-set alert flags
- Trigger-based quantity validations

---

### 7. **backorders** (007_create_backorders.sql)
Sophisticated backorder management system.

**Key Capabilities**:
- Auto-generated backorder numbers
- Expected availability date tracking
- Multiple fulfillment strategies (wait, partial, substitute, cancel)
- Alternative product suggestions
- Customer notification tracking
- Auto-fulfillment when available
- Priority management
- Purchase order linking

**Record Structure**:
```
Columns: 38 | Indexes: 15 | JSONB Fields: 4
Primary Key: UUID | Unique: backorder_number
```

**Calculated Fields**:
- quantity_remaining
- days_backordered

**Automated Features**:
- Auto-generate backorder numbers
- Sync status to order items
- Date change tracking

---

### 8. **returns** (008_create_returns.sql)
Complete RMA (Return Merchandise Authorization) workflow.

**Key Capabilities**:
- Comprehensive return reasons (13 types)
- Multiple resolution types (refund, exchange, store credit, repair)
- Return shipping and label management
- Inspection workflow with photo support
- Item condition assessment and resellability
- Fraud detection for returns
- Return policy validation
- Disposition tracking (restock, liquidate, repair, dispose)
- Vendor claim filing

**Record Structure**:
```
Columns: 59 | Indexes: 18 | JSONB Fields: 9
Primary Key: UUID | Unique: rma_number
```

**Calculated Fields**:
- turnaround_time_days

**Automated Features**:
- Auto-generate RMA numbers
- Return window validation
- Multi-stage approval workflow

---

### 9. **shipments** (009_create_shipments.sql)
Comprehensive shipping and tracking management.

**Key Capabilities**:
- Multi-carrier support
- Multi-package shipment handling
- Real-time tracking event logging
- International shipping with customs
- Delivery options (signature, insurance, leave at door)
- Address validation
- Rate shopping and quotes
- Exception and hold management
- Quality control checks
- Delivery confirmation with photo/signature

**Record Structure**:
```
Columns: 76 | Indexes: 24 | JSONB Fields: 11
Primary Key: UUID | Unique: shipment_number
```

**Calculated Fields**:
- days_in_transit
- is_on_time
- is_delayed

**Automated Features**:
- Auto-generate shipment numbers
- Calculate transit days and on-time status
- Track carrier events

---

### 10. **purchase_orders** (010_create_purchase_orders.sql)
Supplier procurement and purchase order management.

**Key Capabilities**:
- Multiple PO types (standard, blanket, dropship, rush)
- Multi-stage approval workflow
- Partial receiving support
- Over/under receive tolerance
- Receipt tracking with line-item detail
- Quality control requirements
- International shipping (Incoterms)
- Supplier performance tracking
- Dispute management
- Auto-reorder rule integration

**Record Structure**:
```
Columns: 55 | Indexes: 18 | JSONB Fields: 8
Primary Key: UUID | Unique: po_number
```

**Automated Features**:
- Auto-generate PO numbers
- Calculate totals from items
- Version tracking for changes
- Link to triggered orders/backorders

---

### 11. **inventory_transactions** (011_create_inventory_transactions.sql)
Complete audit trail for all inventory movements.

**Key Capabilities**:
- 22 transaction types (receipt, adjustment, allocation, transfer, etc.)
- Before/after quantity snapshots
- Multi-quantity type tracking
- Lot/serial number tracking
- Cost layer tracking
- User and system attribution
- Approval workflow for adjustments
- Reversal support with audit trail
- Batch transaction grouping
- Full integration context

**Record Structure**:
```
Columns: 53 | Indexes: 28 | JSONB Fields: 4
Primary Key: UUID | Unique: transaction_number
```

**Automated Features**:
- Auto-generate transaction numbers
- Trigger-based inventory updates
- Reversal transaction creation
- Quantity change validation

---

## Database Views

### v_dashboard_metrics (001_dashboard_metrics.sql)
Consolidated KPI dashboard combining all metrics.

**Metric Categories**:
- Order Metrics: Today, week, month, year breakdowns
- Inventory Metrics: Stock levels, values, alerts
- Fulfillment Metrics: Shipments, transit times, on-time %
- Customer Metrics: Total, active, new customers
- Backorder Metrics: Active, quantities, status
- Return Metrics: Pending, active, refund amounts
- Purchase Order Metrics: Active, pending approval, overdue

**Output Format**: JSON objects for each metric category

---

### v_inventory_availability (002_inventory_availability.sql)
Detailed product availability across warehouses.

**Sub-Views**:
1. **v_inventory_availability**: Detailed warehouse-level view
2. **v_product_availability_summary**: Aggregated product view
3. **v_low_stock_alerts**: Reorder alerts with severity
4. **v_expiring_inventory**: Expiration tracking

**Key Features**:
- Real-time stock status calculation
- Expiration date tracking
- Days of stock remaining estimates
- Backorder counts
- Recommended reorder quantities

---

## Seed Data Files

### 001_seed_warehouses.sql
Sample warehouse data including:
- Primary East Coast fulfillment center (NYC)
- West Coast distribution center (LA)
- Midwest fulfillment (Chicago)
- Returns processing center (Atlanta)
- 3PL partner warehouse (Dallas)

**Total**: 5 warehouses across different types and regions

---

### 002_seed_customers.sql
Sample customer data including:
- 3 retail customers (various loyalty tiers)
- 2 B2B/wholesale customers (with credit terms)
- 1 distributor (volume pricing)
- 1 suspended account (for testing)

**Total**: 7 customers with realistic order history

---

### 003_seed_products.sql
Sample product catalog including:
- Electronics (laptop, mouse, HDMI cable)
- Home & Garden (chair, lamp)
- Apparel (t-shirt)
- Digital product (software license)
- Bundle (office starter kit)
- Out of stock item (for testing)

**Total**: 10 products across categories

---

## Key Design Features

### JSONB Flexibility
Extensive use of JSONB for:
- **Addresses**: Flexible structure supporting all address formats
- **Metadata**: Custom fields without schema changes
- **Arrays**: Tags, images, notifications, events
- **Nested Objects**: Complex data like shipping details, pricing tiers

### Performance Optimization
- **150+ Indexes**: Covering common query patterns
- **GIN Indexes**: Fast JSONB queries
- **Partial Indexes**: Filtered indexes for specific conditions
- **Composite Indexes**: Multi-column optimization
- **Full-Text Search**: Product and customer search

### Data Integrity
- **Foreign Keys**: Enforced relationships
- **CHECK Constraints**: Business rule validation
- **NOT NULL**: Required field enforcement
- **Unique Constraints**: Prevent duplicates
- **Enums**: Type-safe status values

### Audit & Compliance
- **Soft Deletes**: `deleted_at` on all main tables
- **Timestamps**: `created_at`, `updated_at` tracking
- **Version Tracking**: Optimistic locking support
- **Transaction Log**: Complete inventory audit trail
- **User Attribution**: Who made what changes

### n8n Integration
- **Webhook URLs**: Direct webhook integration per entity
- **Workflow IDs**: Track which workflow processed records
- **Workflow State**: Store workflow progress in JSONB
- **Execution IDs**: Link to n8n execution logs

---

## Database Statistics

### Total Objects Created
```
Tables:             11
Views:              5
Indexes:            150+
Triggers:           15+
Functions:          10+
Sequences:          5
Enums:              20+
Constraints:        50+
```

### Total Columns
```
warehouses:                   22
customers:                    41
products:                     68
orders:                       71
order_items:                  48
inventory:                    44
backorders:                   38
returns:                      59
shipments:                    76
purchase_orders:              55
inventory_transactions:       53
─────────────────────────────
Total:                        575+ columns
```

### JSONB Fields
```
Total JSONB Columns:          70+
GIN Indexes on JSONB:         40+
```

---

## File Structure

```
/home/user/n8n/database/schemas/postgresql/
├── README.md                          # Complete documentation
├── SCHEMA_SUMMARY.md                  # This file
├── install.sh                         # Automated installation script
│
├── migrations/                        # Database migrations (run in order)
│   ├── 001_create_warehouses.sql
│   ├── 002_create_customers.sql
│   ├── 003_create_products.sql
│   ├── 004_create_orders.sql
│   ├── 005_create_order_items.sql
│   ├── 006_create_inventory.sql
│   ├── 007_create_backorders.sql
│   ├── 008_create_returns.sql
│   ├── 009_create_shipments.sql
│   ├── 010_create_purchase_orders.sql
│   └── 011_create_inventory_transactions.sql
│
├── views/                             # Database views for reporting
│   ├── 001_dashboard_metrics.sql
│   └── 002_inventory_availability.sql
│
└── seeds/                             # Sample data for testing
    ├── 001_seed_warehouses.sql
    ├── 002_seed_customers.sql
    └── 003_seed_products.sql
```

---

## Quick Start

### 1. Automated Installation
```bash
cd /home/user/n8n/database/schemas/postgresql
./install.sh --database oms_wms --seed
```

### 2. Manual Installation
```bash
# Create database
createdb oms_wms

# Run migrations
for file in migrations/*.sql; do
    psql -d oms_wms -f "$file"
done

# Create views
for file in views/*.sql; do
    psql -d oms_wms -f "$file"
done

# Load seed data (optional)
for file in seeds/*.sql; do
    psql -d oms_wms -f "$file"
done
```

### 3. Verify Installation
```sql
-- Connect to database
psql -d oms_wms

-- Check tables
\dt

-- Check views
\dv

-- View dashboard
SELECT * FROM v_dashboard_metrics;
```

---

## Common Use Cases

### 1. Create Order Flow
```
Order Created → Order Items Added → Inventory Allocated →
Shipment Created → Tracking Updated → Order Delivered
```

### 2. Backorder Flow
```
Out of Stock → Backorder Created → PO Generated →
Stock Received → Customer Notified → Auto-Fulfilled
```

### 3. Return Flow
```
Return Requested → RMA Created → Label Generated →
Item Received → Inspected → Refund Processed
```

### 4. Inventory Flow
```
PO Created → Stock Received → Inventory Transaction Logged →
Allocated to Order → Picked → Shipped → Transaction Completed
```

---

## Integration with n8n

### Webhook Triggers
- Order creation/update
- Inventory below reorder point
- Shipment status change
- Return request
- Backorder availability

### Scheduled Workflows
- Daily low stock report
- Expiring inventory alerts
- Overdue purchase orders
- Cycle count due list
- Performance metrics

### Event-Driven Automation
- Auto-create PO on low stock
- Auto-fulfill backorders
- Auto-send tracking emails
- Auto-generate return labels
- Auto-update customer metrics

---

## Performance Tuning

### Recommended Settings
```sql
-- Increase work_mem for complex queries
SET work_mem = '256MB';

-- Enable parallel query execution
SET max_parallel_workers_per_gather = 4;

-- Optimize JSONB queries
SET enable_seqscan = off;  -- For specific queries
```

### Maintenance Schedule
- **Daily**: Vacuum high-activity tables
- **Weekly**: Analyze all tables
- **Monthly**: Reindex and archive old data
- **Quarterly**: Full vacuum and performance review

---

## Support

- **Documentation**: See README.md for detailed usage
- **Examples**: Each SQL file contains inline examples
- **n8n Community**: Forum support for workflow integration
- **SQL Reference**: PostgreSQL 12+ documentation

---

**Version**: 1.0.0
**Last Updated**: 2024-01-15
**PostgreSQL Version**: 12+
**License**: Open for OMS/WMS implementations with n8n
