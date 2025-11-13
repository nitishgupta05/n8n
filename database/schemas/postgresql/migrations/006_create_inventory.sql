-- Migration: 006_create_inventory
-- Description: Creates inventory table for multi-warehouse inventory tracking
-- Dependencies: 001_create_warehouses.sql, 003_create_products.sql

-- Drop existing objects
DROP TABLE IF EXISTS inventory CASCADE;
DROP TYPE IF EXISTS inventory_status_enum CASCADE;

-- Create inventory status enum
CREATE TYPE inventory_status_enum AS ENUM (
    'available',
    'reserved',
    'allocated',
    'quarantine',
    'damaged',
    'expired',
    'on_hold'
);

-- Create inventory table
CREATE TABLE inventory (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Foreign Keys
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,

    -- Inventory Levels
    quantity_on_hand INTEGER NOT NULL DEFAULT 0,      -- Physical count
    quantity_available INTEGER NOT NULL DEFAULT 0,    -- Available for sale
    quantity_reserved INTEGER NOT NULL DEFAULT 0,     -- Reserved for orders
    quantity_allocated INTEGER NOT NULL DEFAULT 0,    -- Allocated to orders
    quantity_on_order INTEGER NOT NULL DEFAULT 0,     -- Incoming from POs
    quantity_damaged INTEGER NOT NULL DEFAULT 0,      -- Damaged/unsellable
    quantity_quarantine INTEGER NOT NULL DEFAULT 0,   -- In quarantine/QC

    -- Calculated field (can be virtual or materialized)
    quantity_committed INTEGER GENERATED ALWAYS AS (quantity_reserved + quantity_allocated) STORED,

    -- Status
    status inventory_status_enum DEFAULT 'available',

    -- Bin/Location Information
    primary_bin_location VARCHAR(100),
    bin_locations JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"bin": "A-01-01", "quantity": 100},
    --   {"bin": "B-02-03", "quantity": 50}
    -- ]

    -- Lot/Batch Tracking
    lot_number VARCHAR(100),
    batch_number VARCHAR(100),
    manufactured_date DATE,
    expiration_date DATE,
    received_date DATE,

    -- Serial Number Tracking (for serialized inventory)
    serial_numbers JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"serial": "SN12345", "status": "available"},
    --   {"serial": "SN12346", "status": "allocated"}
    -- ]

    -- Cost Tracking
    unit_cost DECIMAL(15, 2),
    total_value DECIMAL(15, 2) GENERATED ALWAYS AS (quantity_on_hand * COALESCE(unit_cost, 0)) STORED,
    cost_method VARCHAR(50) DEFAULT 'FIFO',  -- FIFO, LIFO, WAC (Weighted Average Cost)

    -- Reorder Information
    reorder_point INTEGER DEFAULT 0,
    reorder_quantity INTEGER DEFAULT 0,
    max_stock_level INTEGER,
    safety_stock INTEGER DEFAULT 0,

    -- Inventory Alerts
    is_below_reorder_point BOOLEAN GENERATED ALWAYS AS (quantity_available <= reorder_point) STORED,
    is_out_of_stock BOOLEAN GENERATED ALWAYS AS (quantity_available <= 0) STORED,
    is_low_stock BOOLEAN DEFAULT false,

    -- Quality Control
    requires_inspection BOOLEAN DEFAULT false,
    inspection_status VARCHAR(50),           -- 'pending', 'approved', 'rejected'
    inspected_by VARCHAR(100),
    inspected_at TIMESTAMP WITH TIME ZONE,

    -- Temperature/Storage Requirements
    storage_requirements JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "temperature_min": 35,
    --   "temperature_max": 45,
    --   "humidity_min": 30,
    --   "humidity_max": 60,
    --   "special_handling": ["fragile", "keep_upright"]
    -- }

    -- Cycle Count Information
    last_counted_at TIMESTAMP WITH TIME ZONE,
    last_count_quantity INTEGER,
    count_variance INTEGER,                  -- Difference from expected
    next_count_date DATE,
    cycle_count_frequency_days INTEGER DEFAULT 90,

    -- ABC Analysis
    abc_classification VARCHAR(1),           -- 'A', 'B', or 'C'
    velocity_category VARCHAR(20),           -- 'fast', 'medium', 'slow', 'obsolete'

    -- Turn Rate (calculated periodically)
    turn_rate DECIMAL(10, 2),                -- Annual inventory turns
    days_on_hand INTEGER,                    -- Average days inventory on hand

    -- Transfer Information
    in_transit_from_warehouse_id UUID REFERENCES warehouses(id),
    expected_transfer_date DATE,
    transfer_reference VARCHAR(100),

    -- External System Integration
    external_inventory_id VARCHAR(255),
    erp_sync_status VARCHAR(50),
    last_synced_at TIMESTAMP WITH TIME ZONE,

    -- Alerts & Notifications
    alert_flags JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- ["low_stock", "expiring_soon", "cycle_count_due"]

    -- n8n Integration
    n8n_webhook_url TEXT,                    -- Webhook for inventory events
    auto_reorder_enabled BOOLEAN DEFAULT false,

    -- Metadata
    notes TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE,

    -- Constraints
    CONSTRAINT inventory_product_warehouse_unique UNIQUE (product_id, warehouse_id, lot_number, batch_number),
    CONSTRAINT check_quantities_non_negative CHECK (
        quantity_on_hand >= 0 AND
        quantity_available >= 0 AND
        quantity_reserved >= 0 AND
        quantity_allocated >= 0 AND
        quantity_on_order >= 0 AND
        quantity_damaged >= 0 AND
        quantity_quarantine >= 0
    ),
    CONSTRAINT check_available_quantity CHECK (
        quantity_available <= quantity_on_hand
    )
);

-- Indexes for performance
CREATE INDEX idx_inventory_product_id ON inventory(product_id);
CREATE INDEX idx_inventory_warehouse_id ON inventory(warehouse_id);
CREATE INDEX idx_inventory_status ON inventory(status);
CREATE INDEX idx_inventory_lot_number ON inventory(lot_number) WHERE lot_number IS NOT NULL;
CREATE INDEX idx_inventory_batch_number ON inventory(batch_number) WHERE batch_number IS NOT NULL;
CREATE INDEX idx_inventory_expiration_date ON inventory(expiration_date) WHERE expiration_date IS NOT NULL;

-- Composite indexes
CREATE INDEX idx_inventory_product_warehouse ON inventory(product_id, warehouse_id);
CREATE INDEX idx_inventory_warehouse_product ON inventory(warehouse_id, product_id);

-- Low stock alerts
CREATE INDEX idx_inventory_low_stock ON inventory(product_id, quantity_available)
    WHERE quantity_available <= reorder_point;

-- Out of stock items
CREATE INDEX idx_inventory_out_of_stock ON inventory(product_id, warehouse_id)
    WHERE quantity_available <= 0;

-- Expiring soon
CREATE INDEX idx_inventory_expiring_soon ON inventory(expiration_date)
    WHERE expiration_date IS NOT NULL AND expiration_date <= CURRENT_DATE + INTERVAL '30 days';

-- Cycle count due
CREATE INDEX idx_inventory_cycle_count_due ON inventory(next_count_date)
    WHERE next_count_date <= CURRENT_DATE;

-- ABC classification queries
CREATE INDEX idx_inventory_abc_classification ON inventory(abc_classification);
CREATE INDEX idx_inventory_velocity ON inventory(velocity_category);

-- GIN indexes for JSONB
CREATE INDEX idx_inventory_bin_locations_gin ON inventory USING GIN (bin_locations);
CREATE INDEX idx_inventory_serial_numbers_gin ON inventory USING GIN (serial_numbers);
CREATE INDEX idx_inventory_metadata_gin ON inventory USING GIN (metadata);
CREATE INDEX idx_inventory_alert_flags_gin ON inventory USING GIN (alert_flags);

-- Comments
COMMENT ON TABLE inventory IS 'Multi-warehouse inventory tracking with lot/serial support';
COMMENT ON COLUMN inventory.quantity_on_hand IS 'Total physical quantity in warehouse';
COMMENT ON COLUMN inventory.quantity_available IS 'Quantity available for sale (on_hand - reserved - allocated - damaged - quarantine)';
COMMENT ON COLUMN inventory.quantity_reserved IS 'Quantity reserved but not yet allocated to specific orders';
COMMENT ON COLUMN inventory.quantity_allocated IS 'Quantity allocated to specific orders';
COMMENT ON COLUMN inventory.quantity_on_order IS 'Quantity on incoming purchase orders';
COMMENT ON COLUMN inventory.quantity_committed IS 'Total committed quantity (reserved + allocated)';
COMMENT ON COLUMN inventory.lot_number IS 'Lot/batch number for lot-tracked products';
COMMENT ON COLUMN inventory.serial_numbers IS 'JSONB array of serial numbers for serialized products';
COMMENT ON COLUMN inventory.abc_classification IS 'ABC analysis classification (A=high value, C=low value)';
COMMENT ON COLUMN inventory.velocity_category IS 'Inventory velocity/turn rate category';
COMMENT ON COLUMN inventory.turn_rate IS 'Annual inventory turnover rate';
COMMENT ON COLUMN inventory.is_below_reorder_point IS 'Auto-calculated flag for reorder alerts';

-- Trigger for updated_at
CREATE TRIGGER update_inventory_updated_at
    BEFORE UPDATE ON inventory
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger to maintain quantity_available calculation
CREATE OR REPLACE FUNCTION calculate_available_quantity()
RETURNS TRIGGER AS $$
BEGIN
    NEW.quantity_available = NEW.quantity_on_hand
        - NEW.quantity_reserved
        - NEW.quantity_allocated
        - NEW.quantity_damaged
        - NEW.quantity_quarantine;

    -- Ensure it doesn't go negative
    IF NEW.quantity_available < 0 THEN
        NEW.quantity_available = 0;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER calculate_inventory_available
    BEFORE INSERT OR UPDATE ON inventory
    FOR EACH ROW
    EXECUTE FUNCTION calculate_available_quantity();

-- Trigger to set alert flags
CREATE OR REPLACE FUNCTION set_inventory_alerts()
RETURNS TRIGGER AS $$
DECLARE
    alerts JSONB := '[]'::jsonb;
BEGIN
    -- Low stock alert
    IF NEW.quantity_available <= NEW.reorder_point THEN
        alerts = alerts || '"low_stock"'::jsonb;
    END IF;

    -- Out of stock alert
    IF NEW.quantity_available <= 0 THEN
        alerts = alerts || '"out_of_stock"'::jsonb;
    END IF;

    -- Expiring soon alert (within 30 days)
    IF NEW.expiration_date IS NOT NULL AND NEW.expiration_date <= CURRENT_DATE + INTERVAL '30 days' THEN
        alerts = alerts || '"expiring_soon"'::jsonb;
    END IF;

    -- Cycle count due alert
    IF NEW.next_count_date IS NOT NULL AND NEW.next_count_date <= CURRENT_DATE THEN
        alerts = alerts || '"cycle_count_due"'::jsonb;
    END IF;

    NEW.alert_flags = alerts;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_inventory_alert_flags
    BEFORE INSERT OR UPDATE ON inventory
    FOR EACH ROW
    EXECUTE FUNCTION set_inventory_alerts();
