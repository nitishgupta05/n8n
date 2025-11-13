-- Migration: 007_create_backorders
-- Description: Creates backorders table for backorder management
-- Dependencies: 003_create_products.sql, 004_create_orders.sql

-- Drop existing objects
DROP TABLE IF EXISTS backorders CASCADE;
DROP TYPE IF EXISTS backorder_status_enum CASCADE;

-- Create backorder status enum
CREATE TYPE backorder_status_enum AS ENUM (
    'pending',
    'awaiting_stock',
    'partially_fulfilled',
    'fulfilled',
    'cancelled',
    'converted_to_preorder'
);

-- Create backorders table
CREATE TABLE backorders (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Foreign Keys
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    order_item_id UUID REFERENCES order_items(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id),
    warehouse_id UUID REFERENCES warehouses(id),

    -- Backorder Information
    backorder_number VARCHAR(50) UNIQUE,     -- Human-readable backorder number
    status backorder_status_enum NOT NULL DEFAULT 'pending',

    -- Product Details (snapshot)
    sku VARCHAR(100) NOT NULL,
    product_name VARCHAR(500) NOT NULL,
    variant_title VARCHAR(255),

    -- Quantities
    quantity_backordered INTEGER NOT NULL,
    quantity_fulfilled INTEGER NOT NULL DEFAULT 0,
    quantity_remaining INTEGER GENERATED ALWAYS AS (quantity_backordered - quantity_fulfilled) STORED,

    -- Pricing (at time of backorder)
    unit_price DECIMAL(15, 2) NOT NULL,
    total_amount DECIMAL(15, 2) NOT NULL,

    -- Expected Availability
    expected_available_date DATE,
    original_expected_date DATE,            -- Track if date changes
    date_changed_count INTEGER DEFAULT 0,

    -- Purchase Order Link (if waiting on incoming stock)
    purchase_order_id UUID,                 -- Reference to purchase_orders table
    incoming_shipment_reference VARCHAR(100),

    -- Customer Communication
    customer_notified BOOLEAN DEFAULT false,
    last_notification_sent_at TIMESTAMP WITH TIME ZONE,
    notification_count INTEGER DEFAULT 0,
    customer_accepts_partial BOOLEAN DEFAULT false,

    -- Alternative Options
    alternative_products JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"product_id": "uuid", "sku": "ALT-001", "name": "Alternative Product", "in_stock": true},
    --   {"product_id": "uuid", "sku": "ALT-002", "name": "Another Option", "in_stock": true}
    -- ]

    substitute_offered BOOLEAN DEFAULT false,
    substitute_accepted BOOLEAN DEFAULT false,
    substitute_product_id UUID REFERENCES products(id),

    -- Fulfillment Strategy
    fulfillment_strategy VARCHAR(50) DEFAULT 'wait',  -- 'wait', 'partial', 'substitute', 'cancel'
    partial_fulfillment_allowed BOOLEAN DEFAULT true,
    auto_fulfill_when_available BOOLEAN DEFAULT true,

    -- Priority
    priority INTEGER DEFAULT 0,              -- Higher number = higher priority
    is_vip_customer BOOLEAN DEFAULT false,
    rush_backorder BOOLEAN DEFAULT false,

    -- Cancellation
    auto_cancel_date DATE,                  -- Auto-cancel if not fulfilled by this date
    cancellation_reason TEXT,
    cancelled_by VARCHAR(100),

    -- Inventory Reservation
    inventory_reserved BOOLEAN DEFAULT false,
    reservation_expires_at TIMESTAMP WITH TIME ZONE,

    -- Fulfillment Information
    fulfilled_at TIMESTAMP WITH TIME ZONE,
    fulfilled_from_warehouse_id UUID REFERENCES warehouses(id),
    fulfillment_tracking_number VARCHAR(255),

    -- Metrics
    days_backordered INTEGER GENERATED ALWAYS AS (
        EXTRACT(DAY FROM (COALESCE(fulfilled_at, NOW()) - created_at))::INTEGER
    ) STORED,

    -- External References
    external_backorder_id VARCHAR(255),
    supplier_backorder_reference VARCHAR(100),

    -- n8n Integration
    n8n_workflow_id VARCHAR(255),
    workflow_triggers JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "notify_on_availability": true,
    --   "auto_purchase_order": false,
    --   "escalate_after_days": 7
    -- }

    -- Metadata
    notes TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    cancelled_at TIMESTAMP WITH TIME ZONE,

    -- Constraints
    CONSTRAINT check_quantities CHECK (
        quantity_backordered > 0 AND
        quantity_fulfilled >= 0 AND
        quantity_fulfilled <= quantity_backordered
    )
);

-- Indexes for performance
CREATE INDEX idx_backorders_order_id ON backorders(order_id);
CREATE INDEX idx_backorders_order_item_id ON backorders(order_item_id);
CREATE INDEX idx_backorders_product_id ON backorders(product_id);
CREATE INDEX idx_backorders_warehouse_id ON backorders(warehouse_id);
CREATE INDEX idx_backorders_status ON backorders(status);
CREATE INDEX idx_backorders_sku ON backorders(sku);
CREATE INDEX idx_backorders_backorder_number ON backorders(backorder_number) WHERE backorder_number IS NOT NULL;
CREATE INDEX idx_backorders_created_at ON backorders(created_at);

-- Expected availability date queries
CREATE INDEX idx_backorders_expected_date ON backorders(expected_available_date)
    WHERE expected_available_date IS NOT NULL;

-- Active backorders
CREATE INDEX idx_backorders_active ON backorders(status, created_at)
    WHERE status IN ('pending', 'awaiting_stock', 'partially_fulfilled');

-- Priority backorders
CREATE INDEX idx_backorders_priority ON backorders(priority DESC, created_at)
    WHERE status IN ('pending', 'awaiting_stock');

-- Rush backorders
CREATE INDEX idx_backorders_rush ON backorders(created_at)
    WHERE rush_backorder = true AND status IN ('pending', 'awaiting_stock');

-- Auto-cancel due
CREATE INDEX idx_backorders_auto_cancel ON backorders(auto_cancel_date)
    WHERE auto_cancel_date IS NOT NULL AND status IN ('pending', 'awaiting_stock');

-- Composite indexes
CREATE INDEX idx_backorders_product_status ON backorders(product_id, status);
CREATE INDEX idx_backorders_warehouse_status ON backorders(warehouse_id, status);

-- GIN indexes for JSONB
CREATE INDEX idx_backorders_alternative_products_gin ON backorders USING GIN (alternative_products);
CREATE INDEX idx_backorders_metadata_gin ON backorders USING GIN (metadata);

-- Comments
COMMENT ON TABLE backorders IS 'Backorder tracking and management for out-of-stock products';
COMMENT ON COLUMN backorders.backorder_number IS 'Human-readable backorder identifier';
COMMENT ON COLUMN backorders.quantity_backordered IS 'Total quantity backordered';
COMMENT ON COLUMN backorders.quantity_fulfilled IS 'Quantity fulfilled so far';
COMMENT ON COLUMN backorders.quantity_remaining IS 'Remaining quantity to fulfill (calculated)';
COMMENT ON COLUMN backorders.expected_available_date IS 'Expected date when product will be available';
COMMENT ON COLUMN backorders.fulfillment_strategy IS 'Strategy for handling backorder (wait, partial, substitute, cancel)';
COMMENT ON COLUMN backorders.auto_fulfill_when_available IS 'Automatically fulfill when inventory becomes available';
COMMENT ON COLUMN backorders.priority IS 'Priority level (higher number = higher priority)';
COMMENT ON COLUMN backorders.days_backordered IS 'Number of days item has been backordered (calculated)';

-- Trigger for updated_at
CREATE TRIGGER update_backorders_updated_at
    BEFORE UPDATE ON backorders
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger to auto-generate backorder number
CREATE OR REPLACE FUNCTION generate_backorder_number()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.backorder_number IS NULL THEN
        NEW.backorder_number = 'BO-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(nextval('backorder_number_seq')::TEXT, 6, '0');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE SEQUENCE backorder_number_seq START 1;

CREATE TRIGGER generate_backorder_number_trigger
    BEFORE INSERT ON backorders
    FOR EACH ROW
    EXECUTE FUNCTION generate_backorder_number();

-- Trigger to update order item backorder status
CREATE OR REPLACE FUNCTION sync_backorder_to_order_item()
RETURNS TRIGGER AS $$
BEGIN
    -- Update the related order_item
    IF NEW.order_item_id IS NOT NULL THEN
        UPDATE order_items
        SET
            is_backordered = CASE
                WHEN NEW.status IN ('pending', 'awaiting_stock', 'partially_fulfilled') THEN true
                ELSE false
            END,
            backorder_eta = NEW.expected_available_date,
            status = CASE
                WHEN NEW.status = 'fulfilled' THEN 'shipped'::order_item_status_enum
                WHEN NEW.status = 'cancelled' THEN 'cancelled'::order_item_status_enum
                WHEN NEW.status IN ('pending', 'awaiting_stock') THEN 'backordered'::order_item_status_enum
                ELSE status
            END
        WHERE id = NEW.order_item_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER sync_backorder_status
    AFTER INSERT OR UPDATE ON backorders
    FOR EACH ROW
    EXECUTE FUNCTION sync_backorder_to_order_item();
