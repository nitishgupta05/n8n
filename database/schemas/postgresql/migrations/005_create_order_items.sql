-- Migration: 005_create_order_items
-- Description: Creates order_items table for order line items
-- Dependencies: 003_create_products.sql, 004_create_orders.sql

-- Drop existing objects
DROP TABLE IF EXISTS order_items CASCADE;
DROP TYPE IF EXISTS order_item_status_enum CASCADE;

-- Create order item status enum
CREATE TYPE order_item_status_enum AS ENUM (
    'pending',
    'allocated',
    'picked',
    'packed',
    'shipped',
    'delivered',
    'cancelled',
    'returned',
    'refunded',
    'backordered'
);

-- Create order_items table
CREATE TABLE order_items (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Foreign Keys
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id UUID REFERENCES products(id),

    -- Line Item Information
    line_number INTEGER NOT NULL,           -- Position in order (1, 2, 3, etc.)
    status order_item_status_enum NOT NULL DEFAULT 'pending',

    -- Product Information (snapshot at time of order)
    sku VARCHAR(100) NOT NULL,
    product_name VARCHAR(500) NOT NULL,
    variant_title VARCHAR(255),             -- e.g., "Blue / Large"
    variant_options JSONB DEFAULT '{}'::jsonb,  -- {"color": "blue", "size": "large"}

    -- Quantity & Units
    quantity INTEGER NOT NULL DEFAULT 1,
    quantity_shipped INTEGER NOT NULL DEFAULT 0,
    quantity_returned INTEGER NOT NULL DEFAULT 0,
    quantity_refunded INTEGER NOT NULL DEFAULT 0,
    quantity_cancelled INTEGER NOT NULL DEFAULT 0,

    -- Unit of measure (for B2B)
    unit_of_measure VARCHAR(50) DEFAULT 'ea',  -- 'ea', 'case', 'pallet', etc.

    -- Pricing (at time of order)
    unit_price DECIMAL(15, 2) NOT NULL,
    unit_cost DECIMAL(15, 2),               -- Cost basis for profit calculations
    line_total DECIMAL(15, 2) NOT NULL,     -- quantity * unit_price
    discount_amount DECIMAL(15, 2) DEFAULT 0.00,
    tax_amount DECIMAL(15, 2) DEFAULT 0.00,
    line_total_with_tax DECIMAL(15, 2) NOT NULL,

    -- Discounts applied to this line item
    discounts_applied JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"description": "BOGO 50% off", "amount": 25.00},
    --   {"description": "Volume discount", "amount": 5.00}
    -- ]

    -- Tax details for this line
    tax_breakdown JSONB DEFAULT '[]'::jsonb,

    -- Fulfillment Information
    warehouse_id UUID REFERENCES warehouses(id),
    bin_location VARCHAR(100),              -- Warehouse bin/location
    is_backordered BOOLEAN DEFAULT false,
    backorder_eta DATE,

    -- Inventory allocation
    inventory_allocated BOOLEAN DEFAULT false,
    allocated_at TIMESTAMP WITH TIME ZONE,
    inventory_reservation_id VARCHAR(255),

    -- Shipping Information
    requires_shipping BOOLEAN DEFAULT true,
    is_shipped BOOLEAN DEFAULT false,
    shipped_at TIMESTAMP WITH TIME ZONE,
    tracking_number VARCHAR(255),

    -- Physical attributes (snapshot from product)
    weight DECIMAL(10, 2),
    weight_unit VARCHAR(10),
    dimensions JSONB DEFAULT '{}'::jsonb,

    -- Special Handling
    is_gift BOOLEAN DEFAULT false,
    gift_message TEXT,
    is_hazmat BOOLEAN DEFAULT false,
    requires_qa BOOLEAN DEFAULT false,
    special_instructions TEXT,

    -- Lot/Serial Tracking
    lot_number VARCHAR(100),
    serial_numbers JSONB DEFAULT '[]'::jsonb,  -- Array of serial numbers
    expiration_date DATE,

    -- Bundle/Kit Handling
    is_bundle_component BOOLEAN DEFAULT false,
    parent_line_item_id UUID REFERENCES order_items(id),
    bundle_components JSONB DEFAULT '[]'::jsonb,

    -- Personalization/Customization
    personalization JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "engraving_text": "Happy Birthday!",
    --   "custom_color": "#FF5733",
    --   "monogram": "JD"
    -- }

    -- Returns & Refunds
    is_returnable BOOLEAN DEFAULT true,
    return_deadline DATE,
    return_reason TEXT,
    refund_amount DECIMAL(15, 2),
    refunded_at TIMESTAMP WITH TIME ZONE,

    -- Digital Products
    download_url TEXT,
    download_count INTEGER DEFAULT 0,
    download_expiry_date TIMESTAMP WITH TIME ZONE,
    license_key VARCHAR(255),

    -- External System References
    external_line_item_id VARCHAR(255),
    supplier_order_number VARCHAR(100),     -- For dropship items

    -- Metadata
    notes TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    custom_fields JSONB DEFAULT '{}'::jsonb,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    cancelled_at TIMESTAMP WITH TIME ZONE,
    fulfilled_at TIMESTAMP WITH TIME ZONE,

    -- Constraints
    CONSTRAINT check_quantity_positive CHECK (quantity > 0),
    CONSTRAINT check_quantities_valid CHECK (
        quantity_shipped <= quantity AND
        quantity_returned <= quantity_shipped AND
        quantity_refunded <= quantity AND
        quantity_cancelled <= quantity
    ),
    CONSTRAINT check_pricing CHECK (unit_price >= 0 AND line_total >= 0)
);

-- Indexes for performance
CREATE INDEX idx_order_items_order_id ON order_items(order_id);
CREATE INDEX idx_order_items_product_id ON order_items(product_id);
CREATE INDEX idx_order_items_sku ON order_items(sku);
CREATE INDEX idx_order_items_status ON order_items(status);
CREATE INDEX idx_order_items_warehouse_id ON order_items(warehouse_id);
CREATE INDEX idx_order_items_created_at ON order_items(created_at);

-- Composite indexes
CREATE INDEX idx_order_items_order_line ON order_items(order_id, line_number);
CREATE INDEX idx_order_items_order_status ON order_items(order_id, status);
CREATE INDEX idx_order_items_product_created ON order_items(product_id, created_at DESC);

-- Backordered items queries
CREATE INDEX idx_order_items_backordered ON order_items(is_backordered, backorder_eta)
    WHERE is_backordered = true;

-- Fulfillment queries
CREATE INDEX idx_order_items_warehouse_status ON order_items(warehouse_id, status)
    WHERE status IN ('pending', 'allocated', 'picked');

-- Tracking number lookups
CREATE INDEX idx_order_items_tracking ON order_items(tracking_number)
    WHERE tracking_number IS NOT NULL;

-- GIN indexes for JSONB
CREATE INDEX idx_order_items_metadata_gin ON order_items USING GIN (metadata);
CREATE INDEX idx_order_items_variant_options_gin ON order_items USING GIN (variant_options);
CREATE INDEX idx_order_items_serial_numbers_gin ON order_items USING GIN (serial_numbers);

-- Comments
COMMENT ON TABLE order_items IS 'Line items for orders with detailed product and fulfillment information';
COMMENT ON COLUMN order_items.line_number IS 'Position of item in order';
COMMENT ON COLUMN order_items.status IS 'Current fulfillment status of this line item';
COMMENT ON COLUMN order_items.quantity IS 'Ordered quantity';
COMMENT ON COLUMN order_items.quantity_shipped IS 'Quantity already shipped';
COMMENT ON COLUMN order_items.inventory_allocated IS 'Whether inventory has been allocated for this item';
COMMENT ON COLUMN order_items.is_bundle_component IS 'Whether this item is part of a bundle';
COMMENT ON COLUMN order_items.parent_line_item_id IS 'Reference to parent item if this is a bundle component';
COMMENT ON COLUMN order_items.lot_number IS 'Lot/batch number for lot-tracked products';
COMMENT ON COLUMN order_items.serial_numbers IS 'Array of serial numbers for serialized products';

-- Trigger for updated_at
CREATE TRIGGER update_order_items_updated_at
    BEFORE UPDATE ON order_items
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger to update order totals when items change
CREATE OR REPLACE FUNCTION update_order_totals()
RETURNS TRIGGER AS $$
BEGIN
    -- Update order subtotal, tax_total, and total
    UPDATE orders
    SET
        subtotal = (
            SELECT COALESCE(SUM(line_total - discount_amount), 0)
            FROM order_items
            WHERE order_id = COALESCE(NEW.order_id, OLD.order_id)
        ),
        tax_total = (
            SELECT COALESCE(SUM(tax_amount), 0)
            FROM order_items
            WHERE order_id = COALESCE(NEW.order_id, OLD.order_id)
        )
    WHERE id = COALESCE(NEW.order_id, OLD.order_id);

    -- Update total (subtotal + tax_total + shipping_total - discount_total)
    UPDATE orders
    SET total = subtotal + tax_total + shipping_total - discount_total + adjustment_total
    WHERE id = COALESCE(NEW.order_id, OLD.order_id);

    RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_order_totals_on_item_change
    AFTER INSERT OR UPDATE OR DELETE ON order_items
    FOR EACH ROW
    EXECUTE FUNCTION update_order_totals();
