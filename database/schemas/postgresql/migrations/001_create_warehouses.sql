-- Migration: 001_create_warehouses
-- Description: Creates warehouses table for multi-warehouse inventory tracking
-- Dependencies: None

-- Drop existing objects
DROP TABLE IF EXISTS warehouses CASCADE;
DROP TYPE IF EXISTS warehouse_type_enum CASCADE;

-- Create warehouse type enum
CREATE TYPE warehouse_type_enum AS ENUM (
    'fulfillment_center',
    'distribution_center',
    'retail_store',
    'dropship',
    '3pl_warehouse',
    'returns_center'
);

-- Create warehouses table
CREATE TABLE warehouses (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Basic Information
    code VARCHAR(50) NOT NULL UNIQUE,  -- Unique warehouse code (e.g., 'WH-NYC-01')
    name VARCHAR(255) NOT NULL,        -- Display name
    type warehouse_type_enum NOT NULL DEFAULT 'fulfillment_center',

    -- Status & Flags
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_primary BOOLEAN NOT NULL DEFAULT false,  -- Primary warehouse flag
    accepts_returns BOOLEAN NOT NULL DEFAULT true,
    accepts_transfers BOOLEAN NOT NULL DEFAULT true,

    -- Address Information (JSONB for flexibility)
    address JSONB NOT NULL DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "street1": "123 Main St",
    --   "street2": "Suite 100",
    --   "city": "New York",
    --   "state": "NY",
    --   "postal_code": "10001",
    --   "country": "US",
    --   "latitude": 40.7128,
    --   "longitude": -74.0060
    -- }

    -- Contact Information
    contact_info JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "phone": "+1-555-0100",
    --   "email": "warehouse@example.com",
    --   "manager_name": "John Doe"
    -- }

    -- Capacity & Metrics
    capacity_info JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "max_cubic_feet": 100000,
    --   "current_utilization": 65.5,
    --   "max_pallets": 500,
    --   "max_sku_count": 10000
    -- }

    -- Operating Hours (JSONB for flexibility)
    operating_hours JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "monday": {"open": "08:00", "close": "17:00"},
    --   "tuesday": {"open": "08:00", "close": "17:00"},
    --   ...
    --   "timezone": "America/New_York"
    -- }

    -- Shipping Configuration
    shipping_methods JSONB DEFAULT '[]'::jsonb,  -- Array of enabled shipping methods
    carrier_accounts JSONB DEFAULT '{}'::jsonb,  -- Carrier API credentials/configs

    -- Integration Settings
    n8n_webhook_url TEXT,              -- n8n webhook for warehouse events
    external_system_id VARCHAR(255),   -- ID in external WMS
    integration_config JSONB DEFAULT '{}'::jsonb,

    -- Metadata
    metadata JSONB DEFAULT '{}'::jsonb,  -- Additional custom fields
    notes TEXT,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE  -- Soft delete support
);

-- Indexes for performance
CREATE INDEX idx_warehouses_code ON warehouses(code);
CREATE INDEX idx_warehouses_is_active ON warehouses(is_active) WHERE is_active = true;
CREATE INDEX idx_warehouses_type ON warehouses(type);
CREATE INDEX idx_warehouses_deleted_at ON warehouses(deleted_at) WHERE deleted_at IS NULL;

-- GIN indexes for JSONB columns
CREATE INDEX idx_warehouses_address_gin ON warehouses USING GIN (address);
CREATE INDEX idx_warehouses_metadata_gin ON warehouses USING GIN (metadata);

-- Specific JSONB path indexes
CREATE INDEX idx_warehouses_city ON warehouses((address->>'city'));
CREATE INDEX idx_warehouses_state ON warehouses((address->>'state'));
CREATE INDEX idx_warehouses_country ON warehouses((address->>'country'));

-- Comments
COMMENT ON TABLE warehouses IS 'Master table for warehouse/fulfillment center information';
COMMENT ON COLUMN warehouses.id IS 'Unique identifier (UUID)';
COMMENT ON COLUMN warehouses.code IS 'Unique warehouse code for easy reference';
COMMENT ON COLUMN warehouses.type IS 'Type of warehouse facility';
COMMENT ON COLUMN warehouses.is_primary IS 'Indicates if this is the primary/default warehouse';
COMMENT ON COLUMN warehouses.address IS 'JSONB field containing full address details including coordinates';
COMMENT ON COLUMN warehouses.n8n_webhook_url IS 'n8n webhook URL for real-time warehouse event notifications';
COMMENT ON COLUMN warehouses.deleted_at IS 'Soft delete timestamp';

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_warehouses_updated_at
    BEFORE UPDATE ON warehouses
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- Example data (commented out - see seeds/warehouses_seed.sql)
/*
INSERT INTO warehouses (code, name, type, is_active, is_primary, address, contact_info) VALUES
('WH-NYC-01', 'New York Fulfillment Center', 'fulfillment_center', true, true,
 '{"street1": "123 Warehouse Blvd", "city": "Brooklyn", "state": "NY", "postal_code": "11201", "country": "US"}'::jsonb,
 '{"phone": "+1-555-0100", "email": "nyc@example.com", "manager_name": "Jane Smith"}'::jsonb);
*/
