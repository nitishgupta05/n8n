-- Migration: 010_create_purchase_orders
-- Description: Creates purchase_orders table for procurement tracking
-- Dependencies: 001_create_warehouses.sql, 003_create_products.sql

-- Drop existing objects
DROP TABLE IF EXISTS purchase_orders CASCADE;
DROP TYPE IF EXISTS po_status_enum CASCADE;
DROP TYPE IF EXISTS po_type_enum CASCADE;

-- Create purchase order status enum
CREATE TYPE po_status_enum AS ENUM (
    'draft',
    'pending_approval',
    'approved',
    'sent_to_supplier',
    'acknowledged',
    'in_production',
    'ready_to_ship',
    'partially_received',
    'received',
    'completed',
    'cancelled',
    'disputed'
);

-- Create purchase order type enum
CREATE TYPE po_type_enum AS ENUM (
    'standard',
    'blanket',
    'drop_ship',
    'consignment',
    'rush',
    'standing'
);

-- Create purchase_orders table
CREATE TABLE purchase_orders (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- PO Identifiers
    po_number VARCHAR(50) NOT NULL UNIQUE,   -- Purchase Order number
    supplier_po_number VARCHAR(100),         -- Supplier's reference number
    external_po_id VARCHAR(255),

    -- Foreign Keys
    destination_warehouse_id UUID REFERENCES warehouses(id),

    -- Status & Type
    status po_status_enum NOT NULL DEFAULT 'draft',
    type po_type_enum NOT NULL DEFAULT 'standard',

    -- Supplier Information
    supplier_id UUID,                        -- Reference to suppliers table (if exists)
    supplier_name VARCHAR(255) NOT NULL,
    supplier_contact VARCHAR(255),
    supplier_email VARCHAR(255),
    supplier_phone VARCHAR(50),

    supplier_address JSONB DEFAULT '{}'::jsonb,

    -- Buyer Information
    buyer_name VARCHAR(100),
    buyer_email VARCHAR(255),
    department VARCHAR(100),
    cost_center VARCHAR(100),

    -- PO Items
    po_items JSONB NOT NULL DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {
    --     "line_number": 1,
    --     "product_id": "uuid",
    --     "sku": "PROD-001",
    --     "product_name": "Widget",
    --     "description": "Blue widget, size large",
    --     "quantity_ordered": 100,
    --     "quantity_received": 0,
    --     "quantity_remaining": 100,
    --     "unit_price": 10.50,
    --     "line_total": 1050.00,
    --     "tax_amount": 84.00,
    --     "expected_delivery_date": "2024-02-15"
    --   }
    -- ]

    -- Totals
    subtotal DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    tax_total DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    shipping_cost DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    discount_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    total DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',

    -- Payment Terms
    payment_terms VARCHAR(100),              -- e.g., 'Net 30', 'COD', '2/10 Net 30'
    payment_method VARCHAR(100),
    payment_status VARCHAR(50) DEFAULT 'unpaid',

    -- Dates
    order_date DATE NOT NULL DEFAULT CURRENT_DATE,
    expected_delivery_date DATE,
    promised_delivery_date DATE,
    actual_delivery_date DATE,
    payment_due_date DATE,

    -- Shipping Information
    shipping_method VARCHAR(100),
    shipping_carrier VARCHAR(100),
    tracking_number VARCHAR(255),
    freight_terms VARCHAR(50),               -- 'FOB Origin', 'FOB Destination', etc.

    ship_to_address JSONB DEFAULT '{}'::jsonb,

    -- Approval Workflow
    requires_approval BOOLEAN DEFAULT true,
    approval_status VARCHAR(50),
    approved_by VARCHAR(100),
    approved_at TIMESTAMP WITH TIME ZONE,
    rejection_reason TEXT,

    approval_chain JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"approver": "manager@example.com", "status": "approved", "timestamp": "2024-01-15T10:00:00Z"},
    --   {"approver": "director@example.com", "status": "pending", "timestamp": null}
    -- ]

    -- Receiving Information
    receiving_notes TEXT,
    partial_receive_allowed BOOLEAN DEFAULT true,
    over_receive_tolerance DECIMAL(5, 2) DEFAULT 5.00,  -- Percentage
    under_receive_tolerance DECIMAL(5, 2) DEFAULT 5.00,

    -- Receipt tracking
    receipts JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {
    --     "receipt_number": "RCV-001",
    --     "received_date": "2024-01-20",
    --     "received_by": "warehouse_user",
    --     "items": [
    --       {"line_number": 1, "sku": "PROD-001", "quantity": 50, "condition": "good"}
    --     ]
    --   }
    -- ]

    total_received_value DECIMAL(15, 2) DEFAULT 0.00,

    -- Quality Control
    qc_required BOOLEAN DEFAULT false,
    qc_status VARCHAR(50),
    qc_notes TEXT,

    -- Contract & Compliance
    contract_reference VARCHAR(100),
    is_contract_po BOOLEAN DEFAULT false,
    compliance_requirements JSONB DEFAULT '[]'::jsonb,
    certifications_required JSONB DEFAULT '[]'::jsonb,

    -- Incoterms (International)
    incoterm VARCHAR(10),                    -- 'EXW', 'FOB', 'CIF', 'DDP', etc.
    port_of_loading VARCHAR(100),
    port_of_discharge VARCHAR(100),

    -- Customs (International)
    customs_value DECIMAL(15, 2),
    customs_cleared BOOLEAN DEFAULT false,
    customs_reference VARCHAR(100),

    -- Supplier Performance
    lead_time_days INTEGER,
    on_time_delivery BOOLEAN,
    quality_rating INTEGER,                  -- 1-5 stars
    supplier_rating INTEGER,                 -- 1-5 stars

    -- Dispute Management
    has_dispute BOOLEAN DEFAULT false,
    dispute_reason TEXT,
    dispute_opened_at TIMESTAMP WITH TIME ZONE,
    dispute_resolved_at TIMESTAMP WITH TIME ZONE,
    dispute_resolution TEXT,

    -- Returns & Rejections
    has_returns BOOLEAN DEFAULT false,
    return_reason TEXT,
    return_amount DECIMAL(15, 2),

    -- Attachments & Documents
    attachments JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"name": "quote.pdf", "url": "https://...", "type": "quote"},
    --   {"name": "invoice.pdf", "url": "https://...", "type": "invoice"}
    -- ]

    -- Special Instructions
    special_instructions TEXT,
    packing_instructions TEXT,
    shipping_instructions TEXT,

    -- Alerts & Notifications
    supplier_notified BOOLEAN DEFAULT false,
    notification_sent_at TIMESTAMP WITH TIME ZONE,
    reminder_count INTEGER DEFAULT 0,
    last_reminder_sent_at TIMESTAMP WITH TIME ZONE,

    -- Auto-Reordering
    is_auto_generated BOOLEAN DEFAULT false,
    auto_reorder_rule_id VARCHAR(255),
    triggered_by VARCHAR(100),               -- 'low_stock', 'backorder', 'scheduled'

    -- Linked Records
    linked_orders JSONB DEFAULT '[]'::jsonb,  -- Orders that triggered this PO
    linked_backorders JSONB DEFAULT '[]'::jsonb,

    -- n8n Integration
    n8n_workflow_id VARCHAR(255),
    workflow_state JSONB DEFAULT '{}'::jsonb,

    -- Priority
    priority VARCHAR(50) DEFAULT 'normal',   -- 'low', 'normal', 'high', 'urgent'
    is_rush_order BOOLEAN DEFAULT false,

    -- Metadata
    tags JSONB DEFAULT '[]'::jsonb,
    notes TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    sent_at TIMESTAMP WITH TIME ZONE,
    acknowledged_at TIMESTAMP WITH TIME ZONE,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    completed_at TIMESTAMP WITH TIME ZONE,

    -- Version tracking
    version INTEGER NOT NULL DEFAULT 1,

    -- Constraints
    CONSTRAINT check_po_totals CHECK (
        subtotal >= 0 AND
        tax_total >= 0 AND
        shipping_cost >= 0 AND
        total >= 0
    ),
    CONSTRAINT check_tolerance CHECK (
        over_receive_tolerance >= 0 AND
        under_receive_tolerance >= 0
    )
);

-- Indexes for performance
CREATE UNIQUE INDEX idx_purchase_orders_po_number ON purchase_orders(po_number);
CREATE INDEX idx_purchase_orders_supplier_po_number ON purchase_orders(supplier_po_number) WHERE supplier_po_number IS NOT NULL;
CREATE INDEX idx_purchase_orders_supplier_id ON purchase_orders(supplier_id) WHERE supplier_id IS NOT NULL;
CREATE INDEX idx_purchase_orders_supplier_name ON purchase_orders(supplier_name);
CREATE INDEX idx_purchase_orders_destination_warehouse ON purchase_orders(destination_warehouse_id);
CREATE INDEX idx_purchase_orders_status ON purchase_orders(status);
CREATE INDEX idx_purchase_orders_type ON purchase_orders(type);
CREATE INDEX idx_purchase_orders_order_date ON purchase_orders(order_date);
CREATE INDEX idx_purchase_orders_expected_delivery ON purchase_orders(expected_delivery_date);
CREATE INDEX idx_purchase_orders_created_at ON purchase_orders(created_at);

-- Active POs
CREATE INDEX idx_purchase_orders_active ON purchase_orders(status, expected_delivery_date)
    WHERE status IN ('sent_to_supplier', 'acknowledged', 'in_production', 'ready_to_ship', 'partially_received');

-- Pending approval
CREATE INDEX idx_purchase_orders_pending_approval ON purchase_orders(created_at)
    WHERE status = 'pending_approval';

-- Overdue deliveries
CREATE INDEX idx_purchase_orders_overdue ON purchase_orders(expected_delivery_date)
    WHERE status NOT IN ('received', 'completed', 'cancelled')
    AND expected_delivery_date < CURRENT_DATE;

-- Auto-generated POs
CREATE INDEX idx_purchase_orders_auto_generated ON purchase_orders(created_at)
    WHERE is_auto_generated = true;

-- Composite indexes
CREATE INDEX idx_purchase_orders_supplier_status ON purchase_orders(supplier_id, status);
CREATE INDEX idx_purchase_orders_warehouse_status ON purchase_orders(destination_warehouse_id, status);

-- GIN indexes for JSONB
CREATE INDEX idx_purchase_orders_po_items_gin ON purchase_orders USING GIN (po_items);
CREATE INDEX idx_purchase_orders_tags_gin ON purchase_orders USING GIN (tags);
CREATE INDEX idx_purchase_orders_metadata_gin ON purchase_orders USING GIN (metadata);
CREATE INDEX idx_purchase_orders_receipts_gin ON purchase_orders USING GIN (receipts);

-- Comments
COMMENT ON TABLE purchase_orders IS 'Purchase orders for supplier procurement';
COMMENT ON COLUMN purchase_orders.po_number IS 'Unique purchase order number';
COMMENT ON COLUMN purchase_orders.status IS 'Current PO status';
COMMENT ON COLUMN purchase_orders.type IS 'Type of purchase order';
COMMENT ON COLUMN purchase_orders.po_items IS 'JSONB array of line items with quantities and pricing';
COMMENT ON COLUMN purchase_orders.payment_terms IS 'Payment terms agreed with supplier';
COMMENT ON COLUMN purchase_orders.freight_terms IS 'Freight/shipping terms (FOB, etc.)';
COMMENT ON COLUMN purchase_orders.receipts IS 'JSONB array of receipt records';
COMMENT ON COLUMN purchase_orders.over_receive_tolerance IS 'Percentage tolerance for over-receiving';
COMMENT ON COLUMN purchase_orders.is_auto_generated IS 'Whether this PO was auto-generated by reorder rules';

-- Trigger for updated_at
CREATE TRIGGER update_purchase_orders_updated_at
    BEFORE UPDATE ON purchase_orders
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Trigger for version increment
CREATE TRIGGER increment_purchase_orders_version
    BEFORE UPDATE ON purchase_orders
    FOR EACH ROW
    EXECUTE FUNCTION increment_version();

-- Trigger to auto-generate PO number
CREATE OR REPLACE FUNCTION generate_po_number()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.po_number IS NULL THEN
        NEW.po_number = 'PO-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(nextval('po_number_seq')::TEXT, 6, '0');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE SEQUENCE po_number_seq START 1;

CREATE TRIGGER generate_po_number_trigger
    BEFORE INSERT ON purchase_orders
    FOR EACH ROW
    WHEN (NEW.po_number IS NULL)
    EXECUTE FUNCTION generate_po_number();

-- Trigger to calculate totals from items
CREATE OR REPLACE FUNCTION calculate_po_totals()
RETURNS TRIGGER AS $$
DECLARE
    item JSONB;
    calc_subtotal DECIMAL(15, 2) := 0;
    calc_tax DECIMAL(15, 2) := 0;
BEGIN
    -- Calculate subtotal and tax from items
    FOR item IN SELECT * FROM jsonb_array_elements(NEW.po_items)
    LOOP
        calc_subtotal := calc_subtotal + COALESCE((item->>'line_total')::DECIMAL, 0);
        calc_tax := calc_tax + COALESCE((item->>'tax_amount')::DECIMAL, 0);
    END LOOP;

    NEW.subtotal := calc_subtotal;
    NEW.tax_total := calc_tax;
    NEW.total := calc_subtotal + calc_tax + NEW.shipping_cost - NEW.discount_amount;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER calculate_po_totals_trigger
    BEFORE INSERT OR UPDATE ON purchase_orders
    FOR EACH ROW
    WHEN (jsonb_array_length(NEW.po_items) > 0)
    EXECUTE FUNCTION calculate_po_totals();
