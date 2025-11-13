# OMS/WMS PostgreSQL Database Schemas for n8n

Comprehensive database schemas for Order Management System (OMS) and Warehouse Management System (WMS) designed to work seamlessly with n8n workflows.

## Table of Contents

- [Overview](#overview)
- [Schema Architecture](#schema-architecture)
- [Database Tables](#database-tables)
- [Entity Relationships](#entity-relationships)
- [Installation](#installation)
- [Usage](#usage)
- [Views and Reports](#views-and-reports)
- [n8n Integration](#n8n-integration)
- [Best Practices](#best-practices)
- [Maintenance](#maintenance)

## Overview

This database schema provides a complete foundation for building modern OMS/WMS systems with features including:

- **Order Management**: Full order lifecycle from creation to fulfillment
- **Inventory Tracking**: Multi-warehouse inventory with lot/serial tracking
- **Backorder Management**: Automated backorder handling and notifications
- **Returns Processing**: Complete RMA workflow with inspection tracking
- **Shipping Integration**: Carrier integration with tracking
- **Purchase Orders**: Supplier management and procurement tracking
- **Audit Trail**: Complete transaction history for compliance

### Key Features

- **JSONB Flexibility**: Extensible schemas using JSONB for addresses, metadata, and custom fields
- **Multi-Warehouse**: Support for multiple fulfillment centers and 3PL partners
- **Real-time Integration**: Built-in webhook support for n8n workflows
- **Performance Optimized**: Strategic indexes including GIN indexes for JSONB queries
- **Audit Ready**: Complete transaction logging and version tracking
- **Scalable Design**: Supports high-volume operations with proper constraints

## Schema Architecture

### Design Principles

1. **Normalization**: Tables are properly normalized to reduce redundancy
2. **Flexibility**: JSONB columns allow for extensibility without schema changes
3. **Performance**: Indexes optimized for common query patterns
4. **Data Integrity**: Foreign keys and constraints ensure data quality
5. **Audit Trail**: Comprehensive logging of all inventory movements
6. **Soft Deletes**: Support for soft deletion with `deleted_at` timestamps

### Technology Stack

- **Database**: PostgreSQL 12+
- **JSON Support**: JSONB for flexible schemas
- **Full-Text Search**: PostgreSQL text search capabilities
- **Triggers**: Automated calculations and updates
- **Enums**: Type-safe status and classification fields

## Database Tables

### Core Tables

#### 1. **warehouses**
Master table for warehouse/fulfillment center information.

**Key Fields**:
- `code`: Unique warehouse identifier (e.g., 'WH-NYC-01')
- `type`: fulfillment_center, distribution_center, 3pl_warehouse, etc.
- `address`: JSONB field with full address and coordinates
- `capacity_info`: Storage capacity metrics
- `operating_hours`: JSONB with daily hours by timezone

**Use Cases**:
- Multi-warehouse inventory allocation
- Shipping origin selection
- Returns processing center assignment

#### 2. **customers**
Customer master data for retail, wholesale, and B2B customers.

**Key Fields**:
- `customer_number`: Human-readable customer ID
- `type`: retail, wholesale, b2b, distributor
- `default_billing_address` / `default_shipping_address`: JSONB addresses
- `lifetime_value`: Calculated customer value
- `risk_score`: Fraud detection score

**Use Cases**:
- Order creation and management
- Customer segmentation
- Payment terms management
- Fraud detection

#### 3. **products**
Product master data supporting physical, digital, and bundle products.

**Key Fields**:
- `sku`: Stock Keeping Unit (unique)
- `type`: physical, digital, service, bundle, kit
- `pricing_tiers`: JSONB array for volume pricing
- `dimensions`: JSONB with size/weight for shipping
- `variant_values`: JSONB for product variants
- `bundle_items`: JSONB array for bundle components

**Use Cases**:
- Product catalog management
- Inventory tracking
- Pricing and promotions
- Shipping calculations

#### 4. **orders**
Master table for all order types with comprehensive status tracking.

**Key Fields**:
- `order_number`: Human-readable order identifier
- `status`: pending, processing, fulfilled, shipped, delivered, etc.
- `fulfillment_status`: unfulfilled, partial, fulfilled
- `payment_status`: unpaid, paid, refunded, etc.
- `billing_address` / `shipping_address`: JSONB addresses
- `workflow_state`: JSONB for n8n workflow progress

**Use Cases**:
- Order processing and fulfillment
- Payment tracking
- Customer order history
- Sales reporting

#### 5. **order_items**
Line items for orders with detailed tracking.

**Key Fields**:
- `line_number`: Position in order
- `quantity_shipped` / `quantity_returned`: Fulfillment tracking
- `lot_number` / `serial_numbers`: Traceability
- `is_backordered`: Backorder flag
- `personalization`: JSONB for custom options

**Use Cases**:
- Order fulfillment
- Inventory allocation
- Partial shipments
- Returns processing

#### 6. **inventory**
Multi-warehouse inventory tracking with lot/serial support.

**Key Fields**:
- `quantity_on_hand`: Physical count
- `quantity_available`: Available for sale (calculated)
- `quantity_reserved` / `quantity_allocated`: Order commitments
- `quantity_on_order`: Incoming from POs
- `lot_number` / `serial_numbers`: Traceability
- `bin_locations`: JSONB array of warehouse locations

**Use Cases**:
- Real-time inventory availability
- Order allocation
- Reorder point alerts
- Cycle counting

#### 7. **backorders**
Backorder tracking and management.

**Key Fields**:
- `backorder_number`: Unique identifier
- `expected_available_date`: ETA for stock
- `fulfillment_strategy`: wait, partial, substitute, cancel
- `auto_fulfill_when_available`: Automation flag
- `alternative_products`: JSONB array of substitutes

**Use Cases**:
- Out-of-stock order management
- Customer communication
- Automatic fulfillment when restocked
- Substitute product suggestions

#### 8. **returns**
Return Merchandise Authorization (RMA) tracking.

**Key Fields**:
- `rma_number`: Unique RMA identifier
- `reason`: defective, wrong_item, changed_mind, etc.
- `resolution_type`: refund, exchange, store_credit
- `return_items`: JSONB array of items being returned
- `inspection_results`: JSONB with inspection details
- `is_resellable`: Restocking eligibility

**Use Cases**:
- Return request processing
- Return label generation
- Inspection workflow
- Refund processing

#### 9. **shipments**
Shipping and tracking information.

**Key Fields**:
- `shipment_number`: Unique identifier
- `tracking_number`: Carrier tracking number
- `carrier` / `carrier_service`: Shipping details
- `shipment_items`: JSONB array of items
- `packages`: JSONB array for multi-package shipments
- `tracking_events`: JSONB array of carrier events

**Use Cases**:
- Shipment creation and label generation
- Tracking updates
- Delivery confirmation
- Performance metrics

#### 10. **purchase_orders**
Purchase order tracking for supplier procurement.

**Key Fields**:
- `po_number`: Unique PO identifier
- `supplier_name`: Supplier information
- `po_items`: JSONB array of items ordered
- `expected_delivery_date`: Expected arrival
- `receipts`: JSONB array of receipt records
- `approval_chain`: JSONB array of approvers

**Use Cases**:
- Supplier ordering
- Receiving workflow
- Auto-reordering
- Supplier performance tracking

#### 11. **inventory_transactions**
Comprehensive audit trail for all inventory changes.

**Key Fields**:
- `transaction_number`: Unique transaction identifier
- `transaction_type`: receipt, adjustment, allocation, ship, etc.
- `quantity`: Change amount (positive or negative)
- `quantity_before` / `quantity_after`: Snapshots
- `performed_by`: User/system identification
- `is_reversed`: Reversal flag

**Use Cases**:
- Inventory audit trail
- Compliance reporting
- Discrepancy investigation
- Historical analysis

## Entity Relationships

```
┌─────────────┐       ┌──────────┐       ┌────────────────┐
│  customers  │──1:N──│  orders  │──1:N──│  order_items   │
└─────────────┘       └──────────┘       └────────────────┘
                           │                      │
                         1:N                    1:N
                           │                      │
                      ┌────────────┐       ┌──────────┐
                      │ shipments  │       │ products │
                      └────────────┘       └──────────┘
                           │                      │
                         N:1                    1:N
                           │                      │
                      ┌────────────┐       ┌───────────┐
                      │ warehouses │──1:N──│ inventory │
                      └────────────┘       └───────────┘
                                                  │
                                                1:N
                                                  │
                                        ┌────────────────────────┐
                                        │ inventory_transactions │
                                        └────────────────────────┘

Additional Relationships:
- orders 1:N backorders
- orders 1:N returns
- warehouses 1:N purchase_orders
- products N:N inventory (via inventory table)
```

## Installation

### Prerequisites

- PostgreSQL 12 or higher
- Superuser or database owner privileges
- `psql` command-line tool or database IDE

### Step 1: Create Database

```bash
# Create database
createdb oms_wms

# Or using psql
psql -U postgres -c "CREATE DATABASE oms_wms;"
```

### Step 2: Run Migrations

Execute migrations in order:

```bash
cd /home/user/n8n/database/schemas/postgresql

# Run all migrations in order
for file in migrations/*.sql; do
    echo "Running $file..."
    psql -U postgres -d oms_wms -f "$file"
done
```

Or manually:

```bash
psql -U postgres -d oms_wms -f migrations/001_create_warehouses.sql
psql -U postgres -d oms_wms -f migrations/002_create_customers.sql
psql -U postgres -d oms_wms -f migrations/003_create_products.sql
# ... and so on
```

### Step 3: Create Views

```bash
psql -U postgres -d oms_wms -f views/001_dashboard_metrics.sql
psql -U postgres -d oms_wms -f views/002_inventory_availability.sql
```

### Step 4: Load Seed Data (Optional)

```bash
psql -U postgres -d oms_wms -f seeds/001_seed_warehouses.sql
psql -U postgres -d oms_wms -f seeds/002_seed_customers.sql
psql -U postgres -d oms_wms -f seeds/003_seed_products.sql
```

### Step 5: Verify Installation

```sql
-- Check table count
SELECT COUNT(*) FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE';

-- Check views
SELECT COUNT(*) FROM information_schema.views
WHERE table_schema = 'public';

-- Verify seed data
SELECT * FROM warehouses;
SELECT * FROM customers;
SELECT * FROM products;
```

## Usage

### Common Operations

#### Create an Order

```sql
-- Insert order
INSERT INTO orders (
    order_number,
    customer_id,
    billing_address,
    shipping_address,
    subtotal,
    tax_total,
    shipping_total,
    total
) VALUES (
    'ORD-20240115-000001',
    (SELECT id FROM customers WHERE email = 'john.doe@example.com'),
    '{"name": "John Doe", "street1": "123 Main St", "city": "New York", "state": "NY", "postal_code": "10001", "country": "US"}'::jsonb,
    '{"name": "John Doe", "street1": "123 Main St", "city": "New York", "state": "NY", "postal_code": "10001", "country": "US"}'::jsonb,
    100.00,
    8.25,
    10.00,
    118.25
) RETURNING id;

-- Add order items
INSERT INTO order_items (
    order_id,
    product_id,
    line_number,
    sku,
    product_name,
    quantity,
    unit_price,
    line_total,
    tax_amount,
    line_total_with_tax
) VALUES (
    'order-id-here',
    (SELECT id FROM products WHERE sku = 'TECH-MOUSE-001'),
    1,
    'TECH-MOUSE-001',
    'Wireless Ergonomic Mouse',
    2,
    39.99,
    79.98,
    6.60,
    86.58
);
```

#### Check Inventory Availability

```sql
-- Check product availability across all warehouses
SELECT * FROM v_product_availability_summary
WHERE sku = 'TECH-LAPTOP-001';

-- Check specific warehouse
SELECT * FROM v_inventory_availability
WHERE sku = 'TECH-LAPTOP-001'
AND warehouse_code = 'WH-NYC-01';
```

#### Create Purchase Order

```sql
INSERT INTO purchase_orders (
    po_number,
    supplier_name,
    supplier_email,
    destination_warehouse_id,
    po_items,
    expected_delivery_date
) VALUES (
    'PO-20240115-000001',
    'TechPro Supplier',
    'orders@techpro.com',
    (SELECT id FROM warehouses WHERE code = 'WH-NYC-01'),
    '[
        {
            "line_number": 1,
            "product_id": "product-uuid",
            "sku": "TECH-LAPTOP-001",
            "product_name": "Professional Laptop",
            "quantity_ordered": 50,
            "unit_price": 650.00,
            "line_total": 32500.00
        }
    ]'::jsonb,
    '2024-02-01'
);
```

#### Log Inventory Transaction

```sql
INSERT INTO inventory_transactions (
    inventory_id,
    product_id,
    warehouse_id,
    transaction_type,
    quantity,
    quantity_before,
    quantity_after,
    sku,
    performed_by,
    reason
) VALUES (
    'inventory-id-here',
    'product-id-here',
    'warehouse-id-here',
    'receipt',
    50,
    10,
    60,
    'TECH-LAPTOP-001',
    'warehouse_user',
    'PO receipt - PO-20240115-000001'
);
```

## Views and Reports

### Dashboard Metrics

```sql
-- Get all dashboard metrics
SELECT * FROM v_dashboard_metrics;

-- Get specific metric sections
SELECT order_metrics FROM v_dashboard_metrics;
SELECT inventory_metrics FROM v_dashboard_metrics;
SELECT fulfillment_metrics FROM v_dashboard_metrics;
```

### Inventory Reports

```sql
-- Low stock alerts
SELECT * FROM v_low_stock_alerts
ORDER BY alert_severity, quantity_available;

-- Expiring inventory
SELECT * FROM v_expiring_inventory
WHERE expiration_status IN ('expired', 'critical')
ORDER BY expiration_date;

-- Product availability summary
SELECT * FROM v_product_availability_summary
WHERE overall_stock_status = 'out_of_stock';
```

### Order Reports

```sql
-- Orders pending fulfillment
SELECT * FROM orders
WHERE fulfillment_status IN ('unfulfilled', 'partial')
AND status NOT IN ('cancelled', 'on_hold')
ORDER BY created_at;

-- Orders by status
SELECT status, COUNT(*), SUM(total)
FROM orders
WHERE created_at >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY status;
```

## n8n Integration

### Webhook Columns

Many tables include webhook integration columns:
- `n8n_webhook_url`: Direct webhook URL for entity events
- `n8n_workflow_id`: Associated workflow identifier
- `workflow_state`: JSONB field to store workflow progress

### Common Integration Patterns

#### 1. Order Processing Workflow

```javascript
// n8n HTTP Request node to create order
{
  "method": "POST",
  "url": "postgresql://...",
  "body": {
    "order_number": "{{$json.order_number}}",
    "customer_id": "{{$json.customer_id}}",
    "n8n_workflow_id": "{{$workflow.id}}",
    "n8n_execution_id": "{{$execution.id}}"
  }
}
```

#### 2. Low Stock Alert Workflow

```sql
-- Query for low stock items
SELECT * FROM v_low_stock_alerts
WHERE alert_severity IN ('critical', 'high')
AND n8n_webhook_url IS NOT NULL;
```

#### 3. Inventory Update Trigger

```sql
-- After inventory update, can trigger webhook
CREATE OR REPLACE FUNCTION notify_inventory_change()
RETURNS TRIGGER AS $$
BEGIN
    -- Store webhook info in transaction
    INSERT INTO inventory_transactions (
        ...
        n8n_workflow_id,
        triggered_by_webhook
    ) VALUES (
        ...
        'workflow-id',
        true
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

### Example n8n Workflows

1. **Order Fulfillment**: Trigger on new order → Check inventory → Allocate stock → Create shipment
2. **Backorder Management**: Trigger on low stock → Create PO → Notify customers when restocked
3. **Returns Processing**: Trigger on return request → Generate label → Update on receipt → Process refund
4. **Inventory Alerts**: Scheduled check → Query low stock → Send notifications → Create POs

## Best Practices

### Data Management

1. **Use Transactions**: Wrap related operations in transactions
2. **Soft Deletes**: Use `deleted_at` instead of hard deletes
3. **Version Control**: Use `version` column for optimistic locking
4. **Audit Trail**: Always log inventory changes via `inventory_transactions`

### Performance

1. **Index Strategy**: Indexes are pre-configured but add custom ones for specific queries
2. **JSONB Queries**: Use GIN indexes for JSONB column searches
3. **Partitioning**: Consider partitioning `inventory_transactions` by date for high volume
4. **Archive Old Data**: Move completed orders older than X months to archive tables

### Security

1. **Row-Level Security**: Enable RLS for multi-tenant environments
2. **Sensitive Data**: Encrypt payment details and PII
3. **Audit Logging**: Enable PostgreSQL audit logging
4. **Access Control**: Use roles and grants appropriately

### Data Integrity

1. **Constraints**: Never disable foreign key constraints
2. **Validation**: Use CHECK constraints for business rules
3. **Triggers**: Validate data in triggers before insert/update
4. **Consistency**: Run regular consistency checks

## Maintenance

### Regular Tasks

#### Daily
```sql
-- Check for low stock
SELECT * FROM v_low_stock_alerts WHERE alert_severity = 'critical';

-- Check pending orders
SELECT COUNT(*) FROM orders WHERE status = 'pending' AND created_at < NOW() - INTERVAL '24 hours';
```

#### Weekly
```sql
-- Vacuum and analyze
VACUUM ANALYZE orders;
VACUUM ANALYZE inventory;
VACUUM ANALYZE inventory_transactions;

-- Check index usage
SELECT schemaname, tablename, indexname, idx_scan
FROM pg_stat_user_indexes
WHERE idx_scan = 0 AND indexname NOT LIKE '%_pkey';
```

#### Monthly
```sql
-- Archive old transactions
INSERT INTO inventory_transactions_archive
SELECT * FROM inventory_transactions
WHERE created_at < NOW() - INTERVAL '90 days';

-- Update statistics
ANALYZE;
```

### Backup Strategy

```bash
# Full backup
pg_dump -U postgres -d oms_wms -F c -f oms_wms_backup_$(date +%Y%m%d).dump

# Schema only
pg_dump -U postgres -d oms_wms --schema-only -f schema_backup.sql

# Data only
pg_dump -U postgres -d oms_wms --data-only -f data_backup.sql
```

### Monitoring Queries

```sql
-- Table sizes
SELECT
    schemaname,
    tablename,
    pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC;

-- Active queries
SELECT pid, usename, state, query_start, query
FROM pg_stat_activity
WHERE state != 'idle'
ORDER BY query_start;

-- Lock monitoring
SELECT * FROM pg_locks WHERE NOT granted;
```

## Support and Contribution

### Documentation
- Full API documentation in each SQL file
- Inline comments explain business logic
- View definitions include usage examples

### Customization
- Add custom fields via JSONB `metadata` columns
- Extend enums as needed (requires migration)
- Create additional indexes for specific queries
- Add custom views for reporting needs

### Troubleshooting

**Issue**: Slow queries on large tables
- **Solution**: Add appropriate indexes, consider partitioning

**Issue**: JSONB queries not using indexes
- **Solution**: Ensure GIN indexes exist, use appropriate operators

**Issue**: Constraint violations
- **Solution**: Check data integrity, review foreign keys

**Issue**: Trigger recursion
- **Solution**: Review trigger logic, add recursion guards

## License

This database schema is designed for use with n8n workflows and is provided as-is for OMS/WMS implementations.

## Version History

- **v1.0.0** (2024-01-15): Initial release with all core tables, views, and seed data

---

For questions, issues, or contributions, please refer to the n8n community forums or documentation.
