-- Migration: 009_create_shipments
-- Description: Creates shipments table for shipping and tracking information
-- Dependencies: 001_create_warehouses.sql, 004_create_orders.sql

-- Drop existing objects
DROP TABLE IF EXISTS shipments CASCADE;
DROP TYPE IF EXISTS shipment_status_enum CASCADE;
DROP TYPE IF EXISTS shipment_type_enum CASCADE;

-- Create shipment status enum
CREATE TYPE shipment_status_enum AS ENUM (
    'pending',
    'processing',
    'ready_to_ship',
    'picked_up',
    'in_transit',
    'out_for_delivery',
    'delivered',
    'delivery_attempted',
    'delivery_failed',
    'returned_to_sender',
    'cancelled',
    'lost',
    'damaged'
);

-- Create shipment type enum
CREATE TYPE shipment_type_enum AS ENUM (
    'standard',
    'express',
    'overnight',
    'international',
    'freight',
    'local_delivery',
    'customer_pickup',
    'dropship'
);

-- Create shipments table
CREATE TABLE shipments (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Foreign Keys
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    warehouse_id UUID REFERENCES warehouses(id),

    -- Shipment Identifiers
    shipment_number VARCHAR(50) NOT NULL UNIQUE,
    tracking_number VARCHAR(255),
    carrier_reference VARCHAR(255),          -- Carrier's internal reference
    external_shipment_id VARCHAR(255),       -- ID from external system

    -- Status & Type
    status shipment_status_enum NOT NULL DEFAULT 'pending',
    type shipment_type_enum NOT NULL DEFAULT 'standard',

    -- Carrier Information
    carrier VARCHAR(100) NOT NULL,           -- e.g., 'UPS', 'FedEx', 'USPS'
    carrier_service VARCHAR(100),            -- e.g., 'Ground', 'Priority', '2-Day'
    carrier_account_number VARCHAR(100),

    -- Shipping Method
    shipping_method VARCHAR(100),
    service_level VARCHAR(50),               -- 'standard', 'expedited', 'overnight'

    -- Shipment Items
    shipment_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {
    --     "order_item_id": "uuid",
    --     "product_id": "uuid",
    --     "sku": "PROD-001",
    --     "product_name": "Widget",
    --     "quantity": 2,
    --     "serial_numbers": ["SN123", "SN124"],
    --     "lot_number": "LOT-001"
    --   }
    -- ]

    -- Package Information
    packages JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {
    --     "package_number": 1,
    --     "tracking_number": "1Z999AA10123456784",
    --     "weight": 5.5,
    --     "weight_unit": "lbs",
    --     "length": 12,
    --     "width": 8,
    --     "height": 6,
    --     "dimension_unit": "inches",
    --     "items": ["item_id_1", "item_id_2"]
    --   }
    -- ]

    package_count INTEGER DEFAULT 1,
    is_multipackage BOOLEAN DEFAULT false,

    -- Weight & Dimensions
    total_weight DECIMAL(10, 2),
    weight_unit VARCHAR(10) DEFAULT 'lbs',

    -- Addresses
    ship_from_address JSONB NOT NULL DEFAULT '{}'::jsonb,
    ship_to_address JSONB NOT NULL DEFAULT '{}'::jsonb,

    -- Address validation
    address_validated BOOLEAN DEFAULT false,
    address_validation_result JSONB DEFAULT '{}'::jsonb,

    -- Shipping Costs
    shipping_cost DECIMAL(10, 2),
    insurance_cost DECIMAL(10, 2),
    additional_fees DECIMAL(10, 2),
    total_cost DECIMAL(10, 2),
    currency VARCHAR(3) DEFAULT 'USD',

    -- Rates & Quotes
    rate_quote_id VARCHAR(255),
    quoted_delivery_days INTEGER,
    rate_details JSONB DEFAULT '{}'::jsonb,

    -- Dates & Times
    estimated_ship_date DATE,
    estimated_delivery_date DATE,
    promised_delivery_date DATE,

    label_created_at TIMESTAMP WITH TIME ZONE,
    picked_at TIMESTAMP WITH TIME ZONE,
    packed_at TIMESTAMP WITH TIME ZONE,
    shipped_at TIMESTAMP WITH TIME ZONE,
    picked_up_at TIMESTAMP WITH TIME ZONE,
    delivered_at TIMESTAMP WITH TIME ZONE,

    -- Delivery window
    delivery_window_start TIMESTAMP WITH TIME ZONE,
    delivery_window_end TIMESTAMP WITH TIME ZONE,

    -- Shipping Label
    label_url TEXT,
    label_format VARCHAR(20) DEFAULT 'PDF',  -- 'PDF', 'PNG', 'ZPL'
    label_size VARCHAR(20) DEFAULT '4x6',    -- '4x6', '4x8', 'letter'
    commercial_invoice_url TEXT,             -- For international shipments

    -- Customs Information (International)
    is_international BOOLEAN DEFAULT false,
    customs_info JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "customs_value": 150.00,
    --   "currency": "USD",
    --   "contents_type": "merchandise",
    --   "contents_explanation": "Electronics",
    --   "eel_pfc": "NOEEI 30.37(a)",
    --   "items": [...]
    -- }

    customs_cleared BOOLEAN DEFAULT false,
    customs_cleared_at TIMESTAMP WITH TIME ZONE,

    -- Delivery Options
    signature_required BOOLEAN DEFAULT false,
    signature_type VARCHAR(50),              -- 'standard', 'adult', 'indirect'
    delivery_confirmation BOOLEAN DEFAULT false,
    leave_at_door BOOLEAN DEFAULT false,
    delivery_instructions TEXT,

    -- Insurance
    insured_value DECIMAL(15, 2),
    insurance_provider VARCHAR(100),
    insurance_policy_number VARCHAR(100),

    -- Tracking Information
    tracking_url TEXT,
    tracking_events JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {
    --     "timestamp": "2024-01-15T10:00:00Z",
    --     "status": "in_transit",
    --     "location": "Memphis, TN",
    --     "description": "Package has left the carrier facility",
    --     "carrier_status_code": "IT"
    --   }
    -- ]

    last_tracking_update TIMESTAMP WITH TIME ZONE,
    tracking_status_code VARCHAR(50),
    tracking_status_description TEXT,

    current_location VARCHAR(255),
    scan_count INTEGER DEFAULT 0,

    -- Delivery Details
    delivered_to_name VARCHAR(255),
    delivered_location VARCHAR(255),         -- e.g., 'Front porch', 'Reception'
    delivery_signature_url TEXT,
    delivery_photo_url TEXT,

    -- Delivery Attempt History
    delivery_attempts INTEGER DEFAULT 0,
    last_delivery_attempt_at TIMESTAMP WITH TIME ZONE,
    delivery_exception TEXT,

    -- Return to Sender
    rts_reason TEXT,
    rts_initiated_at TIMESTAMP WITH TIME ZONE,

    -- Special Handling
    is_hazmat BOOLEAN DEFAULT false,
    hazmat_classification VARCHAR(100),
    is_fragile BOOLEAN DEFAULT false,
    is_perishable BOOLEAN DEFAULT false,
    requires_refrigeration BOOLEAN DEFAULT false,
    special_instructions TEXT,

    -- Gift Options
    is_gift BOOLEAN DEFAULT false,
    gift_message TEXT,
    gift_wrap BOOLEAN DEFAULT false,
    hide_prices BOOLEAN DEFAULT false,

    -- Hold & Exception Management
    on_hold BOOLEAN DEFAULT false,
    hold_reason TEXT,
    hold_started_at TIMESTAMP WITH TIME ZONE,
    hold_released_at TIMESTAMP WITH TIME ZONE,

    exception_occurred BOOLEAN DEFAULT false,
    exception_type VARCHAR(100),             -- 'weather_delay', 'address_issue', 'customs_delay'
    exception_description TEXT,

    -- Customer Communication
    customer_notified BOOLEAN DEFAULT false,
    notifications_sent JSONB DEFAULT '[]'::jsonb,
    sms_notifications_enabled BOOLEAN DEFAULT false,
    email_notifications_enabled BOOLEAN DEFAULT true,

    -- Performance Metrics
    days_in_transit INTEGER,
    is_on_time BOOLEAN,
    is_delayed BOOLEAN DEFAULT false,
    delay_reason TEXT,

    -- Warehouse Operations
    picked_by VARCHAR(100),
    packed_by VARCHAR(100),
    shipped_by VARCHAR(100),
    pick_list_id VARCHAR(100),
    packing_slip_url TEXT,

    -- Quality Control
    qc_performed BOOLEAN DEFAULT false,
    qc_passed BOOLEAN,
    qc_notes TEXT,
    qc_performed_by VARCHAR(100),
    qc_performed_at TIMESTAMP WITH TIME ZONE,

    -- Carrier Integration
    carrier_api_response JSONB DEFAULT '{}'::jsonb,
    rate_shopping_results JSONB DEFAULT '[]'::jsonb,
    void_requested BOOLEAN DEFAULT false,
    voided_at TIMESTAMP WITH TIME ZONE,
    void_reason TEXT,

    -- n8n Integration
    n8n_workflow_id VARCHAR(255),
    webhook_events JSONB DEFAULT '[]'::jsonb,  -- Log of webhook events fired

    -- Metadata
    tags JSONB DEFAULT '[]'::jsonb,
    notes TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    cancelled_at TIMESTAMP WITH TIME ZONE,

    -- Constraints
    CONSTRAINT check_package_count CHECK (package_count > 0),
    CONSTRAINT check_costs CHECK (
        COALESCE(shipping_cost, 0) >= 0 AND
        COALESCE(insurance_cost, 0) >= 0 AND
        COALESCE(total_cost, 0) >= 0
    )
);

-- Indexes for performance
CREATE UNIQUE INDEX idx_shipments_shipment_number ON shipments(shipment_number);
CREATE INDEX idx_shipments_tracking_number ON shipments(tracking_number) WHERE tracking_number IS NOT NULL;
CREATE INDEX idx_shipments_order_id ON shipments(order_id);
CREATE INDEX idx_shipments_warehouse_id ON shipments(warehouse_id);
CREATE INDEX idx_shipments_status ON shipments(status);
CREATE INDEX idx_shipments_type ON shipments(type);
CREATE INDEX idx_shipments_carrier ON shipments(carrier);
CREATE INDEX idx_shipments_created_at ON shipments(created_at);
CREATE INDEX idx_shipments_shipped_at ON shipments(shipped_at);
CREATE INDEX idx_shipments_delivered_at ON shipments(delivered_at);

-- Active shipments
CREATE INDEX idx_shipments_active ON shipments(status, shipped_at)
    WHERE status IN ('in_transit', 'out_for_delivery', 'picked_up');

-- Ready to ship queue
CREATE INDEX idx_shipments_ready_to_ship ON shipments(created_at)
    WHERE status = 'ready_to_ship';

-- Delivery date tracking
CREATE INDEX idx_shipments_delivery_date ON shipments(estimated_delivery_date)
    WHERE estimated_delivery_date IS NOT NULL;

-- Delayed shipments
CREATE INDEX idx_shipments_delayed ON shipments(estimated_delivery_date)
    WHERE is_delayed = true;

-- On hold shipments
CREATE INDEX idx_shipments_on_hold ON shipments(hold_started_at)
    WHERE on_hold = true;

-- Composite indexes
CREATE INDEX idx_shipments_warehouse_status ON shipments(warehouse_id, status);
CREATE INDEX idx_shipments_carrier_status ON shipments(carrier, status);
CREATE INDEX idx_shipments_order_created ON shipments(order_id, created_at);

-- GIN indexes for JSONB
CREATE INDEX idx_shipments_shipment_items_gin ON shipments USING GIN (shipment_items);
CREATE INDEX idx_shipments_packages_gin ON shipments USING GIN (packages);
CREATE INDEX idx_shipments_tracking_events_gin ON shipments USING GIN (tracking_events);
CREATE INDEX idx_shipments_tags_gin ON shipments USING GIN (tags);
CREATE INDEX idx_shipments_metadata_gin ON shipments USING GIN (metadata);

-- Specific JSONB path indexes
CREATE INDEX idx_shipments_destination_country ON shipments((ship_to_address->>'country'));
CREATE INDEX idx_shipments_destination_state ON shipments((ship_to_address->>'state'));

-- Comments
COMMENT ON TABLE shipments IS 'Shipment tracking and carrier integration for orders';
COMMENT ON COLUMN shipments.shipment_number IS 'Unique shipment identifier';
COMMENT ON COLUMN shipments.tracking_number IS 'Carrier tracking number';
COMMENT ON COLUMN shipments.status IS 'Current shipment status';
COMMENT ON COLUMN shipments.type IS 'Shipment type (standard, express, overnight, etc.)';
COMMENT ON COLUMN shipments.shipment_items IS 'JSONB array of items included in shipment';
COMMENT ON COLUMN shipments.packages IS 'JSONB array of package details for multi-package shipments';
COMMENT ON COLUMN shipments.tracking_events IS 'JSONB array of tracking events from carrier';
COMMENT ON COLUMN shipments.is_international IS 'Whether this is an international shipment';
COMMENT ON COLUMN shipments.customs_info IS 'Customs declaration information for international shipments';

-- Trigger for updated_at
CREATE TRIGGER update_shipments_updated_at
    BEFORE UPDATE ON shipments
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger to auto-generate shipment number
CREATE OR REPLACE FUNCTION generate_shipment_number()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.shipment_number IS NULL THEN
        NEW.shipment_number = 'SH-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(nextval('shipment_number_seq')::TEXT, 6, '0');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE SEQUENCE shipment_number_seq START 1;

CREATE TRIGGER generate_shipment_number_trigger
    BEFORE INSERT ON shipments
    FOR EACH ROW
    WHEN (NEW.shipment_number IS NULL)
    EXECUTE FUNCTION generate_shipment_number();

-- Trigger to calculate days in transit
CREATE OR REPLACE FUNCTION calculate_transit_days()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.delivered_at IS NOT NULL AND NEW.shipped_at IS NOT NULL THEN
        NEW.days_in_transit = EXTRACT(DAY FROM (NEW.delivered_at - NEW.shipped_at))::INTEGER;

        -- Determine if on time
        IF NEW.promised_delivery_date IS NOT NULL THEN
            NEW.is_on_time = (NEW.delivered_at::DATE <= NEW.promised_delivery_date);
            NEW.is_delayed = (NEW.delivered_at::DATE > NEW.promised_delivery_date);
        END IF;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER calculate_shipment_metrics
    BEFORE INSERT OR UPDATE ON shipments
    FOR EACH ROW
    EXECUTE FUNCTION calculate_transit_days();
