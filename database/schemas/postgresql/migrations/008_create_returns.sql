-- Migration: 008_create_returns
-- Description: Creates returns table for RMA and return tracking
-- Dependencies: 004_create_orders.sql

-- Drop existing objects
DROP TABLE IF EXISTS returns CASCADE;
DROP TYPE IF EXISTS return_status_enum CASCADE;
DROP TYPE IF EXISTS return_reason_enum CASCADE;
DROP TYPE IF EXISTS return_resolution_enum CASCADE;

-- Create return status enum
CREATE TYPE return_status_enum AS ENUM (
    'requested',
    'pending_approval',
    'approved',
    'rejected',
    'label_sent',
    'in_transit',
    'received',
    'inspecting',
    'processing',
    'completed',
    'cancelled'
);

-- Create return reason enum
CREATE TYPE return_reason_enum AS ENUM (
    'defective',
    'damaged_in_shipping',
    'wrong_item',
    'not_as_described',
    'changed_mind',
    'no_longer_needed',
    'better_price_found',
    'ordered_by_mistake',
    'quality_issue',
    'size_fit',
    'arrived_too_late',
    'unauthorized_purchase',
    'other'
);

-- Create return resolution enum
CREATE TYPE return_resolution_enum AS ENUM (
    'refund',
    'exchange',
    'store_credit',
    'repair',
    'replacement',
    'partial_refund',
    'denied'
);

-- Create returns table
CREATE TABLE returns (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Foreign Keys
    order_id UUID NOT NULL REFERENCES orders(id),
    customer_id UUID REFERENCES customers(id),

    -- RMA Information
    rma_number VARCHAR(50) NOT NULL UNIQUE,  -- Return Merchandise Authorization number
    external_rma_id VARCHAR(255),

    -- Status & Classification
    status return_status_enum NOT NULL DEFAULT 'requested',
    reason return_reason_enum NOT NULL,
    reason_details TEXT,
    resolution_type return_resolution_enum,

    -- Return Request Details
    requested_by VARCHAR(255),               -- Email or customer name
    requested_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),

    -- Approval Process
    requires_approval BOOLEAN DEFAULT true,
    approved_by VARCHAR(100),
    approved_at TIMESTAMP WITH TIME ZONE,
    rejection_reason TEXT,

    -- Return Items (detailed breakdown)
    return_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {
    --     "order_item_id": "uuid",
    --     "product_id": "uuid",
    --     "sku": "PROD-001",
    --     "product_name": "Widget",
    --     "quantity_ordered": 2,
    --     "quantity_to_return": 2,
    --     "quantity_received": 0,
    --     "unit_price": 50.00,
    --     "reason": "defective",
    --     "condition": "damaged"
    --   }
    -- ]

    -- Total Amounts
    total_return_amount DECIMAL(15, 2) NOT NULL,
    refund_amount DECIMAL(15, 2),
    restocking_fee DECIMAL(15, 2) DEFAULT 0.00,
    shipping_refund DECIMAL(15, 2) DEFAULT 0.00,

    -- Return Shipping
    return_shipping_carrier VARCHAR(100),
    return_tracking_number VARCHAR(255),
    return_label_url TEXT,
    prepaid_label_provided BOOLEAN DEFAULT false,
    label_cost DECIMAL(10, 2),

    -- Return shipment status
    shipped_by_customer_at TIMESTAMP WITH TIME ZONE,
    expected_receipt_date DATE,
    received_at TIMESTAMP WITH TIME ZONE,

    -- Return Address
    return_to_warehouse_id UUID REFERENCES warehouses(id),
    return_address JSONB DEFAULT '{}'::jsonb,

    -- Inspection & Quality Check
    inspection_required BOOLEAN DEFAULT true,
    inspection_status VARCHAR(50),           -- 'pending', 'in_progress', 'completed'
    inspected_by VARCHAR(100),
    inspected_at TIMESTAMP WITH TIME ZONE,

    inspection_results JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "condition": "good",
    --   "resellable": true,
    --   "notes": "Minor cosmetic damage on box",
    --   "photos": ["url1", "url2"]
    -- }

    -- Item Condition Assessment
    items_received_condition VARCHAR(50),    -- 'new', 'like_new', 'good', 'fair', 'poor', 'damaged'
    is_resellable BOOLEAN,
    restocking_location VARCHAR(100),

    -- Resolution Details
    refund_processed BOOLEAN DEFAULT false,
    refund_method VARCHAR(100),              -- 'original_payment', 'store_credit', 'check'
    refund_transaction_id VARCHAR(255),
    refunded_at TIMESTAMP WITH TIME ZONE,

    exchange_order_id UUID REFERENCES orders(id),  -- New order created for exchange
    replacement_order_id UUID REFERENCES orders(id),

    store_credit_amount DECIMAL(15, 2),
    store_credit_issued_at TIMESTAMP WITH TIME ZONE,
    store_credit_code VARCHAR(100),

    -- Customer Communication
    customer_notified BOOLEAN DEFAULT false,
    notifications_sent JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"type": "return_approved", "sent_at": "2024-01-15T10:00:00Z"},
    --   {"type": "label_sent", "sent_at": "2024-01-15T10:30:00Z"}
    -- ]

    -- Fraud Prevention
    risk_score DECIMAL(5, 2),
    is_fraud_suspect BOOLEAN DEFAULT false,
    fraud_flags JSONB DEFAULT '[]'::jsonb,
    requires_manual_review BOOLEAN DEFAULT false,

    -- Return Policy
    return_window_days INTEGER DEFAULT 30,
    return_policy_version VARCHAR(50),
    is_within_return_window BOOLEAN DEFAULT true,
    exception_approved BOOLEAN DEFAULT false,
    exception_reason TEXT,

    -- Photos & Documentation
    customer_photos JSONB DEFAULT '[]'::jsonb,     -- Photos from customer
    warehouse_photos JSONB DEFAULT '[]'::jsonb,    -- Photos from warehouse
    supporting_documents JSONB DEFAULT '[]'::jsonb,

    -- Disposition
    disposition VARCHAR(50),                 -- 'restock', 'liquidate', 'repair', 'dispose', 'donate'
    disposed_at TIMESTAMP WITH TIME ZONE,
    disposal_notes TEXT,

    -- Root Cause Analysis (for defects/quality issues)
    defect_category VARCHAR(100),
    quality_issue_reported BOOLEAN DEFAULT false,
    vendor_claim_filed BOOLEAN DEFAULT false,
    vendor_claim_reference VARCHAR(100),

    -- Metrics
    processing_time_hours INTEGER,
    turnaround_time_days INTEGER GENERATED ALWAYS AS (
        EXTRACT(DAY FROM (COALESCE(refunded_at, NOW()) - requested_at))::INTEGER
    ) STORED,

    -- Priority
    priority VARCHAR(50) DEFAULT 'normal',   -- 'low', 'normal', 'high', 'urgent'
    is_vip_customer BOOLEAN DEFAULT false,

    -- n8n Integration
    n8n_workflow_id VARCHAR(255),
    workflow_state JSONB DEFAULT '{}'::jsonb,

    -- Metadata
    tags JSONB DEFAULT '[]'::jsonb,
    notes TEXT,                              -- Internal notes
    metadata JSONB DEFAULT '{}'::jsonb,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    cancelled_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,

    -- Constraints
    CONSTRAINT check_return_amounts CHECK (
        total_return_amount >= 0 AND
        COALESCE(refund_amount, 0) >= 0 AND
        COALESCE(restocking_fee, 0) >= 0
    )
);

-- Indexes for performance
CREATE UNIQUE INDEX idx_returns_rma_number ON returns(rma_number);
CREATE INDEX idx_returns_order_id ON returns(order_id);
CREATE INDEX idx_returns_customer_id ON returns(customer_id);
CREATE INDEX idx_returns_status ON returns(status);
CREATE INDEX idx_returns_reason ON returns(reason);
CREATE INDEX idx_returns_resolution_type ON returns(resolution_type);
CREATE INDEX idx_returns_requested_at ON returns(requested_at);
CREATE INDEX idx_returns_received_at ON returns(received_at);
CREATE INDEX idx_returns_return_to_warehouse_id ON returns(return_to_warehouse_id);
CREATE INDEX idx_returns_tracking_number ON returns(return_tracking_number) WHERE return_tracking_number IS NOT NULL;

-- Pending approval queue
CREATE INDEX idx_returns_pending_approval ON returns(requested_at)
    WHERE status = 'pending_approval';

-- Active returns
CREATE INDEX idx_returns_active ON returns(status, requested_at)
    WHERE status IN ('approved', 'label_sent', 'in_transit', 'received', 'inspecting', 'processing');

-- Inspection queue
CREATE INDEX idx_returns_inspection_queue ON returns(received_at)
    WHERE inspection_required = true AND inspection_status = 'pending';

-- Fraud review queue
CREATE INDEX idx_returns_fraud_review ON returns(requested_at)
    WHERE requires_manual_review = true OR is_fraud_suspect = true;

-- Composite indexes
CREATE INDEX idx_returns_customer_status ON returns(customer_id, status);
CREATE INDEX idx_returns_warehouse_status ON returns(return_to_warehouse_id, status);

-- GIN indexes for JSONB
CREATE INDEX idx_returns_return_items_gin ON returns USING GIN (return_items);
CREATE INDEX idx_returns_tags_gin ON returns USING GIN (tags);
CREATE INDEX idx_returns_metadata_gin ON returns USING GIN (metadata);
CREATE INDEX idx_returns_fraud_flags_gin ON returns USING GIN (fraud_flags);

-- Comments
COMMENT ON TABLE returns IS 'Return Merchandise Authorization (RMA) tracking and management';
COMMENT ON COLUMN returns.rma_number IS 'Unique RMA number for customer reference';
COMMENT ON COLUMN returns.status IS 'Current status of the return';
COMMENT ON COLUMN returns.reason IS 'Reason for return';
COMMENT ON COLUMN returns.resolution_type IS 'How the return will be resolved';
COMMENT ON COLUMN returns.return_items IS 'JSONB array of items being returned with quantities and conditions';
COMMENT ON COLUMN returns.inspection_required IS 'Whether items need inspection before refund';
COMMENT ON COLUMN returns.is_resellable IS 'Whether returned items can be restocked for resale';
COMMENT ON COLUMN returns.restocking_fee IS 'Fee charged for restocking (if applicable)';
COMMENT ON COLUMN returns.turnaround_time_days IS 'Days from request to completion (calculated)';

-- Trigger for updated_at
CREATE TRIGGER update_returns_updated_at
    BEFORE UPDATE ON returns
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger to auto-generate RMA number
CREATE OR REPLACE FUNCTION generate_rma_number()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.rma_number IS NULL THEN
        NEW.rma_number = 'RMA-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(nextval('rma_number_seq')::TEXT, 6, '0');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE SEQUENCE rma_number_seq START 1;

CREATE TRIGGER generate_rma_number_trigger
    BEFORE INSERT ON returns
    FOR EACH ROW
    WHEN (NEW.rma_number IS NULL)
    EXECUTE FUNCTION generate_rma_number();

-- Trigger to validate return window
CREATE OR REPLACE FUNCTION check_return_window()
RETURNS TRIGGER AS $$
DECLARE
    order_date TIMESTAMP WITH TIME ZONE;
    days_since_order INTEGER;
BEGIN
    -- Get order date
    SELECT created_at INTO order_date
    FROM orders
    WHERE id = NEW.order_id;

    -- Calculate days since order
    days_since_order = EXTRACT(DAY FROM (NEW.requested_at - order_date))::INTEGER;

    -- Check if within return window
    NEW.is_within_return_window = (days_since_order <= NEW.return_window_days);

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER check_return_window_trigger
    BEFORE INSERT ON returns
    FOR EACH ROW
    EXECUTE FUNCTION check_return_window();
