-- Migration: 004_create_orders
-- Description: Creates orders table for order management
-- Dependencies: 002_create_customers.sql

-- Drop existing objects
DROP TABLE IF EXISTS orders CASCADE;
DROP TYPE IF EXISTS order_status_enum CASCADE;
DROP TYPE IF EXISTS order_type_enum CASCADE;
DROP TYPE IF EXISTS fulfillment_status_enum CASCADE;
DROP TYPE IF EXISTS payment_status_enum CASCADE;

-- Create order status enum
CREATE TYPE order_status_enum AS ENUM (
    'pending',
    'awaiting_payment',
    'payment_received',
    'processing',
    'on_hold',
    'awaiting_fulfillment',
    'partially_fulfilled',
    'fulfilled',
    'shipped',
    'partially_shipped',
    'delivered',
    'cancelled',
    'refunded',
    'failed'
);

-- Create order type enum
CREATE TYPE order_type_enum AS ENUM (
    'standard',
    'wholesale',
    'subscription',
    'dropship',
    'backorder',
    'preorder',
    'replacement',
    'sample'
);

-- Create fulfillment status enum
CREATE TYPE fulfillment_status_enum AS ENUM (
    'unfulfilled',
    'partial',
    'fulfilled',
    'on_hold',
    'cancelled'
);

-- Create payment status enum
CREATE TYPE payment_status_enum AS ENUM (
    'unpaid',
    'pending',
    'authorized',
    'partially_paid',
    'paid',
    'refunded',
    'partially_refunded',
    'voided',
    'failed'
);

-- Create orders table
CREATE TABLE orders (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Order Identifiers
    order_number VARCHAR(50) NOT NULL UNIQUE,  -- Human-readable order number
    external_order_id VARCHAR(255),            -- ID from external system
    shopify_order_id VARCHAR(100),
    amazon_order_id VARCHAR(100),

    -- Customer Information
    customer_id UUID REFERENCES customers(id),
    guest_email VARCHAR(255),                  -- For guest checkouts
    guest_phone VARCHAR(50),

    -- Order Classification
    type order_type_enum NOT NULL DEFAULT 'standard',
    status order_status_enum NOT NULL DEFAULT 'pending',
    fulfillment_status fulfillment_status_enum NOT NULL DEFAULT 'unfulfilled',
    payment_status payment_status_enum NOT NULL DEFAULT 'unpaid',

    -- Addresses (JSONB for flexibility)
    billing_address JSONB NOT NULL DEFAULT '{}'::jsonb,
    shipping_address JSONB NOT NULL DEFAULT '{}'::jsonb,
    -- Expected structure same as customer addresses

    -- Order Totals
    subtotal DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    tax_total DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    shipping_total DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    discount_total DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    adjustment_total DECIMAL(15, 2) NOT NULL DEFAULT 0.00,  -- Manual adjustments
    total DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',

    -- Discounts & Promotions
    discount_codes JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"code": "SAVE10", "amount": 10.00, "type": "percentage"},
    --   {"code": "FREESHIP", "amount": 5.99, "type": "fixed"}
    -- ]

    promotions_applied JSONB DEFAULT '[]'::jsonb,

    -- Tax Information
    tax_breakdown JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"name": "State Tax", "rate": 0.0825, "amount": 8.25},
    --   {"name": "County Tax", "rate": 0.01, "amount": 1.00}
    -- ]

    is_tax_exempt BOOLEAN DEFAULT false,
    tax_exempt_certificate VARCHAR(100),

    -- Shipping Information
    shipping_method VARCHAR(100),
    shipping_carrier VARCHAR(100),
    requested_ship_date DATE,
    promised_delivery_date DATE,
    estimated_delivery_date DATE,
    actual_ship_date TIMESTAMP WITH TIME ZONE,
    actual_delivery_date TIMESTAMP WITH TIME ZONE,

    -- Shipping preferences
    gift_message TEXT,
    is_gift BOOLEAN DEFAULT false,
    gift_wrap BOOLEAN DEFAULT false,
    signature_required BOOLEAN DEFAULT false,
    delivery_instructions TEXT,

    -- Payment Information
    payment_method VARCHAR(100),            -- e.g., 'credit_card', 'paypal', 'stripe'
    payment_gateway VARCHAR(100),
    transaction_id VARCHAR(255),
    payment_details JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "last4": "4242",
    --   "card_type": "visa",
    --   "authorization_code": "ABC123"
    -- }

    -- Payment dates
    paid_at TIMESTAMP WITH TIME ZONE,
    authorized_at TIMESTAMP WITH TIME ZONE,
    payment_due_date DATE,                  -- For net terms

    -- Fulfillment Information
    assigned_warehouse_id UUID REFERENCES warehouses(id),
    fulfillment_notes TEXT,
    pick_list_printed BOOLEAN DEFAULT false,
    pack_list_printed BOOLEAN DEFAULT false,

    -- Priority & Special Handling
    priority VARCHAR(50) DEFAULT 'normal',  -- e.g., 'low', 'normal', 'high', 'urgent'
    is_rush_order BOOLEAN DEFAULT false,
    special_instructions TEXT,
    requires_qa BOOLEAN DEFAULT false,
    hold_reason TEXT,

    -- Risk & Fraud
    risk_score DECIMAL(5, 2),
    is_fraud_suspect BOOLEAN DEFAULT false,
    fraud_review_status VARCHAR(50),        -- e.g., 'pending', 'approved', 'declined'
    fraud_checks JSONB DEFAULT '{}'::jsonb,

    -- Channel Information
    sales_channel VARCHAR(100),             -- e.g., 'website', 'amazon', 'ebay', 'pos'
    source_campaign VARCHAR(255),
    referrer_url TEXT,
    utm_parameters JSONB DEFAULT '{}'::jsonb,

    -- Customer Communication
    customer_notes TEXT,                    -- Notes from customer
    internal_notes TEXT,                    -- Internal team notes
    notifications_sent JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"type": "order_confirmation", "sent_at": "2024-01-15T10:00:00Z"},
    --   {"type": "shipment_notification", "sent_at": "2024-01-16T14:30:00Z"}
    -- ]

    -- n8n Integration
    n8n_workflow_id VARCHAR(255),
    n8n_execution_id VARCHAR(255),
    workflow_state JSONB DEFAULT '{}'::jsonb,  -- Store workflow progress/state

    -- Subscription Information (for subscription orders)
    subscription_id VARCHAR(255),
    billing_cycle_number INTEGER,
    is_subscription_renewal BOOLEAN DEFAULT false,

    -- B2B Specific
    po_number VARCHAR(100),                 -- Purchase Order number
    customer_reference VARCHAR(255),
    billing_account VARCHAR(100),

    -- Linked Orders
    parent_order_id UUID REFERENCES orders(id),  -- For split orders or related orders
    replacement_for_order_id UUID REFERENCES orders(id),

    -- Metadata & Custom Fields
    tags JSONB DEFAULT '[]'::jsonb,
    metadata JSONB DEFAULT '{}'::jsonb,
    custom_fields JSONB DEFAULT '{}'::jsonb,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,

    -- Version tracking for optimistic locking
    version INTEGER NOT NULL DEFAULT 1
);

-- Indexes for performance
CREATE UNIQUE INDEX idx_orders_order_number ON orders(order_number);
CREATE INDEX idx_orders_customer_id ON orders(customer_id);
CREATE INDEX idx_orders_guest_email ON orders(guest_email) WHERE guest_email IS NOT NULL;
CREATE INDEX idx_orders_status ON orders(status);
CREATE INDEX idx_orders_type ON orders(type);
CREATE INDEX idx_orders_fulfillment_status ON orders(fulfillment_status);
CREATE INDEX idx_orders_payment_status ON orders(payment_status);
CREATE INDEX idx_orders_assigned_warehouse_id ON orders(assigned_warehouse_id);
CREATE INDEX idx_orders_created_at ON orders(created_at);
CREATE INDEX idx_orders_updated_at ON orders(updated_at);
CREATE INDEX idx_orders_paid_at ON orders(paid_at);
CREATE INDEX idx_orders_completed_at ON orders(completed_at);
CREATE INDEX idx_orders_deleted_at ON orders(deleted_at) WHERE deleted_at IS NULL;

-- Composite indexes for common queries
CREATE INDEX idx_orders_customer_status ON orders(customer_id, status);
CREATE INDEX idx_orders_status_created ON orders(status, created_at DESC);
CREATE INDEX idx_orders_warehouse_status ON orders(assigned_warehouse_id, fulfillment_status);
CREATE INDEX idx_orders_sales_channel_created ON orders(sales_channel, created_at DESC);

-- Date range queries
CREATE INDEX idx_orders_ship_date ON orders(requested_ship_date);
CREATE INDEX idx_orders_delivery_date ON orders(promised_delivery_date);

-- External IDs
CREATE INDEX idx_orders_external_order_id ON orders(external_order_id) WHERE external_order_id IS NOT NULL;
CREATE INDEX idx_orders_shopify_order_id ON orders(shopify_order_id) WHERE shopify_order_id IS NOT NULL;

-- GIN indexes for JSONB
CREATE INDEX idx_orders_tags_gin ON orders USING GIN (tags);
CREATE INDEX idx_orders_metadata_gin ON orders USING GIN (metadata);
CREATE INDEX idx_orders_billing_address_gin ON orders USING GIN (billing_address);
CREATE INDEX idx_orders_shipping_address_gin ON orders USING GIN (shipping_address);
CREATE INDEX idx_orders_discount_codes_gin ON orders USING GIN (discount_codes);

-- Specific JSONB path indexes
CREATE INDEX idx_orders_shipping_country ON orders((shipping_address->>'country'));
CREATE INDEX idx_orders_shipping_state ON orders((shipping_address->>'state'));
CREATE INDEX idx_orders_shipping_postal_code ON orders((shipping_address->>'postal_code'));

-- Comments
COMMENT ON TABLE orders IS 'Master table for all order types and statuses';
COMMENT ON COLUMN orders.order_number IS 'Human-readable unique order identifier';
COMMENT ON COLUMN orders.type IS 'Order type (standard, wholesale, subscription, etc.)';
COMMENT ON COLUMN orders.status IS 'Overall order status';
COMMENT ON COLUMN orders.fulfillment_status IS 'Fulfillment progress status';
COMMENT ON COLUMN orders.payment_status IS 'Payment processing status';
COMMENT ON COLUMN orders.risk_score IS 'Fraud/risk assessment score';
COMMENT ON COLUMN orders.n8n_workflow_id IS 'Associated n8n workflow for this order';
COMMENT ON COLUMN orders.workflow_state IS 'Store current workflow execution state';
COMMENT ON COLUMN orders.version IS 'Version number for optimistic locking';

-- Trigger for updated_at
CREATE TRIGGER update_orders_updated_at
    BEFORE UPDATE ON orders
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger for version increment (optimistic locking)
CREATE OR REPLACE FUNCTION increment_version()
RETURNS TRIGGER AS $$
BEGIN
    NEW.version = OLD.version + 1;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER increment_orders_version
    BEFORE UPDATE ON orders
    FOR EACH ROW
    EXECUTE FUNCTION increment_version();
