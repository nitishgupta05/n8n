-- Migration: 003_create_products
-- Description: Creates products table for product master data
-- Dependencies: None

-- Drop existing objects
DROP TABLE IF EXISTS products CASCADE;
DROP TYPE IF EXISTS product_type_enum CASCADE;
DROP TYPE IF EXISTS product_status_enum CASCADE;

-- Create product type enum
CREATE TYPE product_type_enum AS ENUM (
    'physical',
    'digital',
    'service',
    'bundle',
    'kit',
    'subscription'
);

-- Create product status enum
CREATE TYPE product_status_enum AS ENUM (
    'active',
    'inactive',
    'discontinued',
    'pending',
    'out_of_stock',
    'backordered'
);

-- Create products table
CREATE TABLE products (
    -- Primary Key
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    -- Product Identifiers
    sku VARCHAR(100) NOT NULL UNIQUE,    -- Stock Keeping Unit
    upc VARCHAR(50),                     -- Universal Product Code
    ean VARCHAR(50),                     -- European Article Number
    isbn VARCHAR(20),                    -- For books
    asin VARCHAR(20),                    -- Amazon Standard Identification Number
    mpn VARCHAR(100),                    -- Manufacturer Part Number
    gtin VARCHAR(50),                    -- Global Trade Item Number

    -- Basic Information
    name VARCHAR(500) NOT NULL,
    slug VARCHAR(500) UNIQUE,            -- URL-friendly name
    description TEXT,
    short_description TEXT,

    -- Product Classification
    type product_type_enum NOT NULL DEFAULT 'physical',
    status product_status_enum NOT NULL DEFAULT 'active',

    -- Brand & Manufacturer
    brand VARCHAR(255),
    manufacturer VARCHAR(255),
    supplier VARCHAR(255),

    -- Categories & Organization
    category VARCHAR(255),
    subcategory VARCHAR(255),
    product_line VARCHAR(255),
    tags JSONB DEFAULT '[]'::jsonb,

    -- Pricing
    cost DECIMAL(15, 2),                 -- Cost to acquire/produce
    price DECIMAL(15, 2) NOT NULL,       -- Retail price
    msrp DECIMAL(15, 2),                 -- Manufacturer suggested retail price
    wholesale_price DECIMAL(15, 2),      -- Wholesale/B2B price
    currency VARCHAR(3) DEFAULT 'USD',

    -- Pricing tiers for volume/customer types
    pricing_tiers JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"min_quantity": 10, "price": 45.00},
    --   {"min_quantity": 50, "price": 40.00}
    -- ]

    -- Physical Attributes (for shipping calculations)
    dimensions JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "length": 10.5,
    --   "width": 8.0,
    --   "height": 3.0,
    --   "unit": "inches",
    --   "weight": 2.5,
    --   "weight_unit": "pounds"
    -- }

    -- Inventory Settings
    track_inventory BOOLEAN DEFAULT true,
    manage_stock BOOLEAN DEFAULT true,
    allow_backorder BOOLEAN DEFAULT false,

    -- Stock thresholds
    low_stock_threshold INTEGER DEFAULT 10,
    out_of_stock_threshold INTEGER DEFAULT 0,
    reorder_point INTEGER DEFAULT 20,
    reorder_quantity INTEGER DEFAULT 100,
    max_stock_level INTEGER,

    -- Safety stock by warehouse
    safety_stock_levels JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "warehouse_id_1": 50,
    --   "warehouse_id_2": 30
    -- }

    -- Product Options/Variants
    has_variants BOOLEAN DEFAULT false,
    variant_attributes JSONB DEFAULT '[]'::jsonb,  -- e.g., ["color", "size"]
    parent_product_id UUID REFERENCES products(id),
    variant_values JSONB DEFAULT '{}'::jsonb,      -- e.g., {"color": "blue", "size": "L"}

    -- Images & Media
    images JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"url": "https://...", "alt": "Product front", "position": 1, "is_primary": true},
    --   {"url": "https://...", "alt": "Product back", "position": 2}
    -- ]

    videos JSONB DEFAULT '[]'::jsonb,
    documents JSONB DEFAULT '[]'::jsonb,  -- Manuals, spec sheets, etc.

    -- SEO & Marketing
    meta_title VARCHAR(255),
    meta_description TEXT,
    meta_keywords JSONB DEFAULT '[]'::jsonb,

    -- Shipping Configuration
    is_shippable BOOLEAN DEFAULT true,
    requires_shipping BOOLEAN DEFAULT true,
    free_shipping BOOLEAN DEFAULT false,
    shipping_class VARCHAR(100),         -- e.g., 'standard', 'oversized', 'hazmat'
    hs_code VARCHAR(20),                 -- Harmonized System code for customs
    country_of_origin VARCHAR(3),        -- ISO country code

    -- Restrictions
    age_restricted BOOLEAN DEFAULT false,
    min_age INTEGER,
    is_hazmat BOOLEAN DEFAULT false,
    restricted_states JSONB DEFAULT '[]'::jsonb,
    restricted_countries JSONB DEFAULT '[]'::jsonb,

    -- Digital Products
    download_url TEXT,
    download_limit INTEGER,
    download_expiry_days INTEGER,
    license_key_required BOOLEAN DEFAULT false,

    -- Bundled Products (for bundles/kits)
    bundle_items JSONB DEFAULT '[]'::jsonb,
    -- Expected structure:
    -- [
    --   {"product_id": "uuid", "quantity": 2},
    --   {"product_id": "uuid", "quantity": 1}
    -- ]

    -- Subscription Settings
    subscription_config JSONB DEFAULT '{}'::jsonb,
    -- Expected structure:
    -- {
    --   "billing_interval": "monthly",
    --   "billing_interval_count": 1,
    --   "trial_days": 14
    -- }

    -- Quality & Compliance
    quality_checks_required BOOLEAN DEFAULT false,
    certifications JSONB DEFAULT '[]'::jsonb,  -- e.g., ["organic", "fair_trade"]
    expiration_tracking BOOLEAN DEFAULT false,
    lot_tracking BOOLEAN DEFAULT false,
    serial_tracking BOOLEAN DEFAULT false,

    -- External System Integration
    external_product_id VARCHAR(255),
    shopify_product_id VARCHAR(100),
    amazon_asin VARCHAR(20),
    ebay_item_id VARCHAR(100),

    -- Metadata & Custom Fields
    metadata JSONB DEFAULT '{}'::jsonb,
    custom_fields JSONB DEFAULT '{}'::jsonb,
    notes TEXT,

    -- Timestamps
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    deleted_at TIMESTAMP WITH TIME ZONE,
    discontinued_at TIMESTAMP WITH TIME ZONE,
    available_from TIMESTAMP WITH TIME ZONE,
    available_until TIMESTAMP WITH TIME ZONE
);

-- Indexes for performance
CREATE UNIQUE INDEX idx_products_sku ON products(sku);
CREATE INDEX idx_products_upc ON products(upc) WHERE upc IS NOT NULL;
CREATE INDEX idx_products_ean ON products(ean) WHERE ean IS NOT NULL;
CREATE INDEX idx_products_asin ON products(asin) WHERE asin IS NOT NULL;
CREATE INDEX idx_products_slug ON products(slug);
CREATE INDEX idx_products_name ON products(name);
CREATE INDEX idx_products_type ON products(type);
CREATE INDEX idx_products_status ON products(status);
CREATE INDEX idx_products_brand ON products(brand);
CREATE INDEX idx_products_category ON products(category);
CREATE INDEX idx_products_parent_product_id ON products(parent_product_id);
CREATE INDEX idx_products_deleted_at ON products(deleted_at) WHERE deleted_at IS NULL;

-- Composite indexes
CREATE INDEX idx_products_status_type ON products(status, type);
CREATE INDEX idx_products_category_subcategory ON products(category, subcategory);

-- Price range queries
CREATE INDEX idx_products_price ON products(price);
CREATE INDEX idx_products_cost ON products(cost);

-- GIN indexes for JSONB
CREATE INDEX idx_products_tags_gin ON products USING GIN (tags);
CREATE INDEX idx_products_metadata_gin ON products USING GIN (metadata);
CREATE INDEX idx_products_variant_values_gin ON products USING GIN (variant_values);
CREATE INDEX idx_products_images_gin ON products USING GIN (images);

-- Full-text search
CREATE INDEX idx_products_search ON products USING GIN (
    to_tsvector('english',
        COALESCE(name, '') || ' ' ||
        COALESCE(description, '') || ' ' ||
        COALESCE(brand, '') || ' ' ||
        COALESCE(sku, '')
    )
);

-- Comments
COMMENT ON TABLE products IS 'Product master data for all product types';
COMMENT ON COLUMN products.sku IS 'Unique Stock Keeping Unit identifier';
COMMENT ON COLUMN products.type IS 'Product type (physical, digital, service, bundle, etc.)';
COMMENT ON COLUMN products.status IS 'Current product status';
COMMENT ON COLUMN products.pricing_tiers IS 'JSONB array of volume-based pricing tiers';
COMMENT ON COLUMN products.dimensions IS 'JSONB object with length, width, height, weight for shipping';
COMMENT ON COLUMN products.track_inventory IS 'Whether to track inventory levels for this product';
COMMENT ON COLUMN products.allow_backorder IS 'Allow orders when out of stock';
COMMENT ON COLUMN products.has_variants IS 'Whether this product has variants (size, color, etc.)';
COMMENT ON COLUMN products.parent_product_id IS 'Reference to parent product if this is a variant';
COMMENT ON COLUMN products.bundle_items IS 'JSONB array of products included in bundle';
COMMENT ON COLUMN products.lot_tracking IS 'Whether to track by lot/batch number';
COMMENT ON COLUMN products.serial_tracking IS 'Whether to track individual serial numbers';

-- Trigger for updated_at
CREATE TRIGGER update_products_updated_at
    BEFORE UPDATE ON products
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();
