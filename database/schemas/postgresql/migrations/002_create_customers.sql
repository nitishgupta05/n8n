-- Migration: 002_create_customers
-- Description: Creates customers table for customer information
-- Dependencies: None

-- Drop existing objects
DROP TABLE IF EXISTS customers CASCADE;
DROP TYPE IF EXISTS customer_type_enum CASCADE;
DROP TYPE IF EXISTS customer_status_enum CASCADE;

-- Create customer type enum
CREATE TYPE customer_type_enum AS ENUM (
    'retail',
    'wholesale',
    'b2b',
    'distributor',
    'internal'
);

-- Create customer status enum
CREATE TYPE customer_status_enum AS ENUM (
    'active',
    'inactive',
    'suspended',
    'pending_verification',
    'closed'
);

-- Create customers table
CREATE TABLE customers (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Basic Information
    customer_number VARCHAR(50) UNIQUE,  -- Human-readable customer number
    email VARCHAR(255) NOT NULL,
    phone VARCHAR(50),

    -- Customer Type & Status
    type customer_type_enum NOT NULL DEFAULT 'retail',
    status customer_status_enum NOT NULL DEFAULT 'active',

    -- Name Information
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    company_name VARCHAR(255),

    -- For B2B/Wholesale
    tax_id VARCHAR(50),                  -- Tax ID / VAT number
    business_license VARCHAR(100),

    -- Default Addresses (JSONB)
    default_billing_address JSONB DEFAULT '{}'::jsonb,
    default_shipping_address JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "name": "John Doe",
    --   "street1": "123 Main St",
    --   "street2": "Apt 4B",
    --   "city": "New York",
    --   "state": "NY",
    --   "postal_code": "10001",
    --   "country": "US",
    --   "phone": "+1-555-0100",
    --   "is_residential": true
    -- }

    -- All saved addresses
    saved_addresses JSONB DEFAULT '[]'::jsonb,  -- Array of address objects

    -- Payment Information
    payment_terms VARCHAR(50),           -- e.g., 'net_30', 'cod', 'prepaid'
    credit_limit DECIMAL(15, 2),
    payment_methods JSONB DEFAULT '[]'::jsonb,  -- Array of saved payment methods

    -- Preferences
    marketing_opt_in BOOLEAN DEFAULT false,
    email_notifications BOOLEAN DEFAULT true,
    sms_notifications BOOLEAN DEFAULT false,
    preferred_language VARCHAR(10) DEFAULT 'en',
    preferred_currency VARCHAR(3) DEFAULT 'USD',

    -- Customer Metrics
    lifetime_value DECIMAL(15, 2) DEFAULT 0.00,
    total_orders INTEGER DEFAULT 0,
    total_spent DECIMAL(15, 2) DEFAULT 0.00,
    average_order_value DECIMAL(15, 2) DEFAULT 0.00,
    last_order_date TIMESTAMP WITH TIME ZONE,

    -- Risk & Fraud
    risk_score DECIMAL(5, 2),            -- 0-100 risk score
    is_verified BOOLEAN DEFAULT false,
    verification_date TIMESTAMP WITH TIME ZONE,
    fraud_flags JSONB DEFAULT '[]'::jsonb,

    -- Loyalty & Rewards
    loyalty_tier VARCHAR(50),            -- e.g., 'bronze', 'silver', 'gold'
    loyalty_points INTEGER DEFAULT 0,
    referral_code VARCHAR(50) UNIQUE,
    referred_by_customer_id UUID REFERENCES customers(id),

    -- External System Integration
    external_customer_id VARCHAR(255),   -- ID in external CRM/system
    shopify_customer_id VARCHAR(100),
    stripe_customer_id VARCHAR(100),
    n8n_webhook_url TEXT,                -- Customer-specific webhook

    -- Tags & Segmentation
    tags JSONB DEFAULT '[]'::jsonb,      -- Array of tag strings
    segments JSONB DEFAULT '[]'::jsonb,  -- Array of segment identifiers

    -- Metadata
    metadata JSONB DEFAULT '{}'::jsonb,
    notes TEXT,                          -- Internal notes about customer

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE,
    last_login_at TIMESTAMP WITH TIME ZONE
);

-- Indexes for performance
CREATE UNIQUE INDEX idx_customers_customer_number ON customers(customer_number) WHERE customer_number IS NOT NULL;
CREATE INDEX idx_customers_email ON customers(email);
CREATE INDEX idx_customers_phone ON customers(phone);
CREATE INDEX idx_customers_type ON customers(type);
CREATE INDEX idx_customers_status ON customers(status);
CREATE INDEX idx_customers_company_name ON customers(company_name) WHERE company_name IS NOT NULL;
CREATE INDEX idx_customers_created_at ON customers(created_at);
CREATE INDEX idx_customers_last_order_date ON customers(last_order_date);
CREATE INDEX idx_customers_deleted_at ON customers(deleted_at) WHERE deleted_at IS NULL;

-- Composite indexes
CREATE INDEX idx_customers_status_type ON customers(status, type);
CREATE INDEX idx_customers_name ON customers(last_name, first_name);

-- GIN indexes for JSONB
CREATE INDEX idx_customers_tags_gin ON customers USING GIN (tags);
CREATE INDEX idx_customers_segments_gin ON customers USING GIN (segments);
CREATE INDEX idx_customers_metadata_gin ON customers USING GIN (metadata);
CREATE INDEX idx_customers_billing_address_gin ON customers USING GIN (default_billing_address);
CREATE INDEX idx_customers_shipping_address_gin ON customers USING GIN (default_shipping_address);

-- Full-text search index
CREATE INDEX idx_customers_search ON customers USING GIN (
    to_tsvector('english',
        COALESCE(first_name, '') || ' ' ||
        COALESCE(last_name, '') || ' ' ||
        COALESCE(company_name, '') || ' ' ||
        COALESCE(email, '')
    )
);

-- Comments
COMMENT ON TABLE customers IS 'Customer master data including retail, wholesale, and B2B customers';
COMMENT ON COLUMN customers.customer_number IS 'Human-readable customer identifier';
COMMENT ON COLUMN customers.type IS 'Customer type (retail, wholesale, B2B, etc.)';
COMMENT ON COLUMN customers.status IS 'Current customer account status';
COMMENT ON COLUMN customers.lifetime_value IS 'Calculated lifetime value of customer';
COMMENT ON COLUMN customers.risk_score IS 'Fraud/risk score from 0-100';
COMMENT ON COLUMN customers.n8n_webhook_url IS 'Customer-specific webhook for events';
COMMENT ON COLUMN customers.tags IS 'JSONB array of tags for segmentation';
COMMENT ON COLUMN customers.segments IS 'JSONB array of customer segments';

-- Trigger for updated_at
CREATE TRIGGER update_customers_updated_at
    BEFORE UPDATE ON customers
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
