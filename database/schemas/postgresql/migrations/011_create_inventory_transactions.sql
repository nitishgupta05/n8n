-- Migration: 011_create_inventory_transactions
-- Description: Creates inventory_transactions table for audit trail of inventory changes
-- Dependencies: 001_create_warehouses.sql, 003_create_products.sql, 006_create_inventory.sql

-- Drop existing objects
DROP TABLE IF EXISTS inventory_transactions CASCADE;
DROP TYPE IF EXISTS transaction_type_enum CASCADE;

-- Create transaction type enum
CREATE TYPE transaction_type_enum AS ENUM (
    'receipt',                -- Receiving inventory
    'adjustment_increase',    -- Manual increase adjustment
    'adjustment_decrease',    -- Manual decrease adjustment
    'allocation',             -- Allocating to order
    'deallocation',          -- Releasing allocation
    'reservation',           -- Reserving inventory
    'release_reservation',   -- Releasing reservation
    'pick',                  -- Picked for order
    'pack',                  -- Packed for shipment
    'ship',                  -- Shipped to customer
    'return_receipt',        -- Customer return received
    'damage',                -- Damaged inventory
    'loss',                  -- Lost/shrinkage
    'found',                 -- Found inventory (count correction)
    'cycle_count',           -- Cycle count adjustment
    'transfer_out',          -- Transfer to another warehouse
    'transfer_in',           -- Transfer from another warehouse
    'quarantine',            -- Move to quarantine
    'release_quarantine',    -- Release from quarantine
    'dispose',               -- Disposal of inventory
    'conversion',            -- Convert to another product (kitting)
    'consume',               -- Consumed for production
    'produce'                -- Produced from manufacturing
);

-- Create inventory_transactions table
CREATE TABLE inventory_transactions (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Foreign Keys
    inventory_id UUID REFERENCES inventory(id) ON DELETE CASCADE,
    product_id UUID NOT NULL REFERENCES products(id),
    warehouse_id UUID NOT NULL REFERENCES warehouses(id),

    -- Transaction Information
    transaction_number VARCHAR(50) UNIQUE,   -- Unique transaction identifier
    transaction_type transaction_type_enum NOT NULL,
    transaction_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),

    -- Quantity Changes
    quantity INTEGER NOT NULL,               -- Positive or negative
    quantity_before INTEGER NOT NULL,        -- Snapshot before transaction
    quantity_after INTEGER NOT NULL,         -- Snapshot after transaction

    -- Specific Quantity Types Affected
    quantity_on_hand_change INTEGER DEFAULT 0,
    quantity_available_change INTEGER DEFAULT 0,
    quantity_reserved_change INTEGER DEFAULT 0,
    quantity_allocated_change INTEGER DEFAULT 0,
    quantity_damaged_change INTEGER DEFAULT 0,
    quantity_quarantine_change INTEGER DEFAULT 0,

    -- Product Details (snapshot)
    sku VARCHAR(100) NOT NULL,
    product_name VARCHAR(500),

    -- Location Information
    from_warehouse_id UUID REFERENCES warehouses(id),
    to_warehouse_id UUID REFERENCES warehouses(id),
    from_bin_location VARCHAR(100),
    to_bin_location VARCHAR(100),

    -- Lot/Serial Tracking
    lot_number VARCHAR(100),
    batch_number VARCHAR(100),
    serial_numbers JSONB DEFAULT '[]'::jsonb,
    expiration_date DATE,

    -- Cost/Value Tracking
    unit_cost DECIMAL(15, 2),
    total_value DECIMAL(15, 2) GENERATED ALWAYS AS (ABS(quantity) * COALESCE(unit_cost, 0)) STORED,

    -- Related Records
    order_id UUID REFERENCES orders(id),
    order_number VARCHAR(50),
    shipment_id UUID,                        -- Reference to shipments table
    return_id UUID,                          -- Reference to returns table
    purchase_order_id UUID,                  -- Reference to purchase_orders table
    transfer_id VARCHAR(100),                -- Transfer reference number

    -- User & System Information
    user_id VARCHAR(255),
    username VARCHAR(100),
    performed_by VARCHAR(255),               -- Name or ID of person/system
    performed_via VARCHAR(100),              -- 'manual', 'api', 'n8n', 'import', 'system'

    -- Reason & Documentation
    reason VARCHAR(255),
    reason_code VARCHAR(50),                 -- Standardized reason code
    notes TEXT,
    reference_number VARCHAR(255),           -- External reference

    -- Approval (for adjustments)
    requires_approval BOOLEAN DEFAULT false,
    approved_by VARCHAR(100),
    approved_at TIMESTAMP WITH TIME ZONE,

    -- Count/Audit Information (for cycle counts)
    expected_quantity INTEGER,
    actual_quantity INTEGER,
    variance INTEGER,
    variance_percentage DECIMAL(5, 2),

    -- Quality Information
    condition_status VARCHAR(50),            -- 'new', 'used', 'damaged', 'defective'
    quality_grade VARCHAR(20),               -- 'A', 'B', 'C', etc.

    -- Costing Method Context
    cost_method VARCHAR(50),                 -- 'FIFO', 'LIFO', 'WAC'
    cost_layer_id VARCHAR(100),              -- Reference to specific cost layer

    -- Reversal Information
    is_reversed BOOLEAN DEFAULT false,
    reversed_by_transaction_id UUID REFERENCES inventory_transactions(id),
    reversed_at TIMESTAMP WITH TIME ZONE,
    reversal_reason TEXT,

    -- Bulk Transaction Grouping
    batch_id VARCHAR(100),                   -- Group related transactions
    is_part_of_batch BOOLEAN DEFAULT false,

    -- Integration Context
    external_transaction_id VARCHAR(255),
    erp_sync_status VARCHAR(50),
    last_synced_at TIMESTAMP WITH TIME ZONE,

    -- n8n Integration
    n8n_workflow_id VARCHAR(255),
    n8n_execution_id VARCHAR(255),
    triggered_by_webhook BOOLEAN DEFAULT false,

    -- Audit Trail
    ip_address VARCHAR(45),
    user_agent TEXT,
    session_id VARCHAR(255),

    -- Attachments (photos, documents)
    attachments JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"type": "photo", "url": "https://...", "description": "Damage photo"},
    --   {"type": "document", "url": "https://...", "description": "Count sheet"}
    -- ]

    -- Flags
    is_manual_adjustment BOOLEAN DEFAULT false,
    is_system_generated BOOLEAN DEFAULT false,
    is_correction BOOLEAN DEFAULT false,

    -- Metadata
    metadata JSONB DEFAULT '{}'::jsonb,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),

    -- Constraints
    CONSTRAINT check_quantity_change CHECK (
        quantity_after = quantity_before + quantity
    )
);

-- Indexes for performance
CREATE INDEX idx_inventory_transactions_inventory_id ON inventory_transactions(inventory_id);
CREATE INDEX idx_inventory_transactions_product_id ON inventory_transactions(product_id);
CREATE INDEX idx_inventory_transactions_warehouse_id ON inventory_transactions(warehouse_id);
CREATE INDEX idx_inventory_transactions_transaction_type ON inventory_transactions(transaction_type);
CREATE INDEX idx_inventory_transactions_transaction_date ON inventory_transactions(transaction_date DESC);
CREATE INDEX idx_inventory_transactions_transaction_number ON inventory_transactions(transaction_number) WHERE transaction_number IS NOT NULL;
CREATE INDEX idx_inventory_transactions_sku ON inventory_transactions(sku);
CREATE INDEX idx_inventory_transactions_lot_number ON inventory_transactions(lot_number) WHERE lot_number IS NOT NULL;

-- Related records indexes
CREATE INDEX idx_inventory_transactions_order_id ON inventory_transactions(order_id) WHERE order_id IS NOT NULL;
CREATE INDEX idx_inventory_transactions_shipment_id ON inventory_transactions(shipment_id) WHERE shipment_id IS NOT NULL;
CREATE INDEX idx_inventory_transactions_return_id ON inventory_transactions(return_id) WHERE return_id IS NOT NULL;
CREATE INDEX idx_inventory_transactions_purchase_order_id ON inventory_transactions(purchase_order_id) WHERE purchase_order_id IS NOT NULL;

-- Transfer tracking
CREATE INDEX idx_inventory_transactions_transfer_out ON inventory_transactions(from_warehouse_id, transaction_type)
    WHERE transaction_type = 'transfer_out';
CREATE INDEX idx_inventory_transactions_transfer_in ON inventory_transactions(to_warehouse_id, transaction_type)
    WHERE transaction_type = 'transfer_in';

-- User activity
CREATE INDEX idx_inventory_transactions_user_id ON inventory_transactions(user_id, transaction_date DESC)
    WHERE user_id IS NOT NULL;

-- Pending approval
CREATE INDEX idx_inventory_transactions_pending_approval ON inventory_transactions(created_at)
    WHERE requires_approval = true AND approved_at IS NULL;

-- Reversals
CREATE INDEX idx_inventory_transactions_reversed ON inventory_transactions(transaction_date)
    WHERE is_reversed = true;

-- Batch operations
CREATE INDEX idx_inventory_transactions_batch_id ON inventory_transactions(batch_id)
    WHERE batch_id IS NOT NULL;

-- Composite indexes
CREATE INDEX idx_inventory_transactions_product_date ON inventory_transactions(product_id, transaction_date DESC);
CREATE INDEX idx_inventory_transactions_warehouse_date ON inventory_transactions(warehouse_id, transaction_date DESC);
CREATE INDEX idx_inventory_transactions_product_warehouse ON inventory_transactions(product_id, warehouse_id, transaction_date DESC);
CREATE INDEX idx_inventory_transactions_type_date ON inventory_transactions(transaction_type, transaction_date DESC);

-- GIN indexes for JSONB
CREATE INDEX idx_inventory_transactions_serial_numbers_gin ON inventory_transactions USING GIN (serial_numbers);
CREATE INDEX idx_inventory_transactions_metadata_gin ON inventory_transactions USING GIN (metadata);
CREATE INDEX idx_inventory_transactions_attachments_gin ON inventory_transactions USING GIN (attachments);

-- Partial indexes for common queries
CREATE INDEX idx_inventory_transactions_recent ON inventory_transactions(transaction_date DESC)
    WHERE transaction_date >= NOW() - INTERVAL '90 days';

CREATE INDEX idx_inventory_transactions_adjustments ON inventory_transactions(transaction_date DESC, quantity)
    WHERE transaction_type IN ('adjustment_increase', 'adjustment_decrease', 'cycle_count');

-- Comments
COMMENT ON TABLE inventory_transactions IS 'Comprehensive audit trail for all inventory movements and changes';
COMMENT ON COLUMN inventory_transactions.transaction_type IS 'Type of inventory transaction';
COMMENT ON COLUMN inventory_transactions.quantity IS 'Quantity change (positive for increase, negative for decrease)';
COMMENT ON COLUMN inventory_transactions.quantity_before IS 'Inventory quantity before this transaction';
COMMENT ON COLUMN inventory_transactions.quantity_after IS 'Inventory quantity after this transaction';
COMMENT ON COLUMN inventory_transactions.from_warehouse_id IS 'Source warehouse for transfers';
COMMENT ON COLUMN inventory_transactions.to_warehouse_id IS 'Destination warehouse for transfers';
COMMENT ON COLUMN inventory_transactions.performed_via IS 'System or method used to perform transaction';
COMMENT ON COLUMN inventory_transactions.is_reversed IS 'Whether this transaction has been reversed';
COMMENT ON COLUMN inventory_transactions.reversed_by_transaction_id IS 'Reference to the reversal transaction';
COMMENT ON COLUMN inventory_transactions.batch_id IS 'Batch identifier for grouped transactions';

-- Trigger to auto-generate transaction number
CREATE OR REPLACE FUNCTION generate_transaction_number()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.transaction_number IS NULL THEN
        NEW.transaction_number = 'TXN-' || TO_CHAR(NOW(), 'YYYYMMDD') || '-' || LPAD(nextval('transaction_number_seq')::TEXT, 8, '0');
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE SEQUENCE transaction_number_seq START 1;

CREATE TRIGGER generate_transaction_number_trigger
    BEFORE INSERT ON inventory_transactions
    FOR EACH ROW
    WHEN (NEW.transaction_number IS NULL)
    EXECUTE FUNCTION generate_transaction_number();

-- Trigger to update inventory quantities based on transaction
CREATE OR REPLACE FUNCTION process_inventory_transaction()
RETURNS TRIGGER AS $$
DECLARE
    current_inventory RECORD;
BEGIN
    -- Get current inventory record
    SELECT * INTO current_inventory
    FROM inventory
    WHERE id = NEW.inventory_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Inventory record not found for inventory_id: %', NEW.inventory_id;
    END IF;

    -- Store snapshot before transaction
    NEW.quantity_before := current_inventory.quantity_on_hand;
    NEW.quantity_after := current_inventory.quantity_on_hand + NEW.quantity;

    -- Update inventory based on transaction type
    CASE NEW.transaction_type
        WHEN 'receipt', 'adjustment_increase', 'found', 'return_receipt', 'transfer_in', 'release_quarantine', 'produce' THEN
            UPDATE inventory
            SET quantity_on_hand = quantity_on_hand + NEW.quantity
            WHERE id = NEW.inventory_id;

        WHEN 'adjustment_decrease', 'damage', 'loss', 'dispose', 'transfer_out', 'quarantine', 'consume' THEN
            UPDATE inventory
            SET quantity_on_hand = quantity_on_hand - ABS(NEW.quantity)
            WHERE id = NEW.inventory_id;

        WHEN 'allocation' THEN
            UPDATE inventory
            SET quantity_allocated = quantity_allocated + ABS(NEW.quantity)
            WHERE id = NEW.inventory_id;

        WHEN 'deallocation' THEN
            UPDATE inventory
            SET quantity_allocated = quantity_allocated - ABS(NEW.quantity)
            WHERE id = NEW.inventory_id;

        WHEN 'reservation' THEN
            UPDATE inventory
            SET quantity_reserved = quantity_reserved + ABS(NEW.quantity)
            WHERE id = NEW.inventory_id;

        WHEN 'release_reservation' THEN
            UPDATE inventory
            SET quantity_reserved = quantity_reserved - ABS(NEW.quantity)
            WHERE id = NEW.inventory_id;

        WHEN 'ship', 'pick' THEN
            UPDATE inventory
            SET
                quantity_allocated = quantity_allocated - ABS(NEW.quantity),
                quantity_on_hand = quantity_on_hand - ABS(NEW.quantity)
            WHERE id = NEW.inventory_id;

        WHEN 'cycle_count' THEN
            -- Variance is handled separately
            IF NEW.actual_quantity IS NOT NULL THEN
                UPDATE inventory
                SET quantity_on_hand = NEW.actual_quantity
                WHERE id = NEW.inventory_id;
            END IF;

        ELSE
            -- Default: adjust on_hand quantity
            UPDATE inventory
            SET quantity_on_hand = quantity_on_hand + NEW.quantity
            WHERE id = NEW.inventory_id;
    END CASE;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER process_inventory_transaction_trigger
    BEFORE INSERT ON inventory_transactions
    FOR EACH ROW
    EXECUTE FUNCTION process_inventory_transaction();

-- Function to create reversal transaction
CREATE OR REPLACE FUNCTION create_reversal_transaction(
    p_transaction_id UUID,
    p_reversal_reason TEXT,
    p_performed_by VARCHAR
)
RETURNS UUID AS $$
DECLARE
    original_txn RECORD;
    new_txn_id UUID;
BEGIN
    -- Get original transaction
    SELECT * INTO original_txn
    FROM inventory_transactions
    WHERE id = p_transaction_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Transaction not found: %', p_transaction_id;
    END IF;

    IF original_txn.is_reversed THEN
        RAISE EXCEPTION 'Transaction already reversed: %', p_transaction_id;
    END IF;

    -- Create reversal transaction (opposite quantity)
    INSERT INTO inventory_transactions (
        inventory_id,
        product_id,
        warehouse_id,
        transaction_type,
        quantity,
        sku,
        product_name,
        lot_number,
        batch_number,
        serial_numbers,
        unit_cost,
        performed_by,
        reason,
        notes,
        is_reversed,
        metadata
    ) VALUES (
        original_txn.inventory_id,
        original_txn.product_id,
        original_txn.warehouse_id,
        original_txn.transaction_type,
        -original_txn.quantity,  -- Opposite quantity
        original_txn.sku,
        original_txn.product_name,
        original_txn.lot_number,
        original_txn.batch_number,
        original_txn.serial_numbers,
        original_txn.unit_cost,
        p_performed_by,
        'Reversal: ' || COALESCE(original_txn.reason, ''),
        'Reversal of transaction ' || original_txn.transaction_number || '. Reason: ' || p_reversal_reason,
        false,
        jsonb_build_object('reversal_of', p_transaction_id)
    ) RETURNING id INTO new_txn_id;

    -- Mark original as reversed
    UPDATE inventory_transactions
    SET
        is_reversed = true,
        reversed_by_transaction_id = new_txn_id,
        reversed_at = NOW()
    WHERE id = p_transaction_id;

    RETURN new_txn_id;
END;
$$ LANGUAGE plpgsql;

COMMENT ON FUNCTION create_reversal_transaction IS 'Creates a reversal transaction for a given transaction ID';
