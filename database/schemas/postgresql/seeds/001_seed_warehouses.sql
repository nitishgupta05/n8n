-- Seed Data: Warehouses
-- Description: Sample warehouse/fulfillment center data for testing

-- Clear existing data (optional - comment out for production)
-- TRUNCATE warehouses CASCADE;

INSERT INTO warehouses (
    code,
    name,
    type,
    is_active,
    is_primary,
    accepts_returns,
    accepts_transfers,
    address,
    contact_info,
    capacity_info,
    operating_hours,
    shipping_methods,
    notes
) VALUES
-- Primary East Coast Fulfillment Center
(
    'WH-NYC-01',
    'New York Fulfillment Center',
    'fulfillment_center',
    true,
    true,
    true,
    true,
    '{
        "street1": "123 Warehouse Blvd",
        "street2": "Building A",
        "city": "Brooklyn",
        "state": "NY",
        "postal_code": "11201",
        "country": "US",
        "latitude": 40.6944,
        "longitude": -73.9213
    }'::jsonb,
    '{
        "phone": "+1-555-0100",
        "email": "nyc@example.com",
        "manager_name": "Jane Smith",
        "manager_phone": "+1-555-0101"
    }'::jsonb,
    '{
        "max_cubic_feet": 100000,
        "current_utilization": 65.5,
        "max_pallets": 500,
        "max_sku_count": 10000
    }'::jsonb,
    '{
        "monday": {"open": "08:00", "close": "17:00"},
        "tuesday": {"open": "08:00", "close": "17:00"},
        "wednesday": {"open": "08:00", "close": "17:00"},
        "thursday": {"open": "08:00", "close": "17:00"},
        "friday": {"open": "08:00", "close": "17:00"},
        "saturday": {"open": "09:00", "close": "13:00"},
        "sunday": {"open": null, "close": null},
        "timezone": "America/New_York"
    }'::jsonb,
    '["ups_ground", "ups_2day", "ups_overnight", "fedex_ground", "fedex_express", "usps_priority"]'::jsonb,
    'Primary fulfillment center for East Coast operations'
),

-- West Coast Fulfillment Center
(
    'WH-LAX-01',
    'Los Angeles Distribution Center',
    'distribution_center',
    true,
    false,
    true,
    true,
    '{
        "street1": "456 Pacific Ave",
        "city": "Los Angeles",
        "state": "CA",
        "postal_code": "90021",
        "country": "US",
        "latitude": 34.0407,
        "longitude": -118.2468
    }'::jsonb,
    '{
        "phone": "+1-555-0200",
        "email": "lax@example.com",
        "manager_name": "Mike Johnson"
    }'::jsonb,
    '{
        "max_cubic_feet": 150000,
        "current_utilization": 72.3,
        "max_pallets": 750,
        "max_sku_count": 15000
    }'::jsonb,
    '{
        "monday": {"open": "07:00", "close": "18:00"},
        "tuesday": {"open": "07:00", "close": "18:00"},
        "wednesday": {"open": "07:00", "close": "18:00"},
        "thursday": {"open": "07:00", "close": "18:00"},
        "friday": {"open": "07:00", "close": "18:00"},
        "saturday": {"open": "08:00", "close": "14:00"},
        "sunday": {"open": null, "close": null},
        "timezone": "America/Los_Angeles"
    }'::jsonb,
    '["ups_ground", "fedex_ground", "fedex_express", "usps_priority"]'::jsonb,
    'West Coast distribution hub'
),

-- Midwest Fulfillment Center
(
    'WH-CHI-01',
    'Chicago Fulfillment Center',
    'fulfillment_center',
    true,
    false,
    true,
    true,
    '{
        "street1": "789 Industrial Pkwy",
        "city": "Chicago",
        "state": "IL",
        "postal_code": "60612",
        "country": "US",
        "latitude": 41.8781,
        "longitude": -87.6298
    }'::jsonb,
    '{
        "phone": "+1-555-0300",
        "email": "chi@example.com",
        "manager_name": "Sarah Williams"
    }'::jsonb,
    '{
        "max_cubic_feet": 80000,
        "current_utilization": 55.8,
        "max_pallets": 400,
        "max_sku_count": 8000
    }'::jsonb,
    '{
        "monday": {"open": "08:00", "close": "17:00"},
        "tuesday": {"open": "08:00", "close": "17:00"},
        "wednesday": {"open": "08:00", "close": "17:00"},
        "thursday": {"open": "08:00", "close": "17:00"},
        "friday": {"open": "08:00", "close": "17:00"},
        "timezone": "America/Chicago"
    }'::jsonb,
    '["ups_ground", "fedex_ground", "usps_priority"]'::jsonb,
    'Central US fulfillment operations'
),

-- Returns Processing Center
(
    'WH-ATL-RC',
    'Atlanta Returns Center',
    'returns_center',
    true,
    false,
    true,
    false,
    '{
        "street1": "321 Return Way",
        "city": "Atlanta",
        "state": "GA",
        "postal_code": "30303",
        "country": "US",
        "latitude": 33.7490,
        "longitude": -84.3880
    }'::jsonb,
    '{
        "phone": "+1-555-0400",
        "email": "returns@example.com",
        "manager_name": "Tom Davis"
    }'::jsonb,
    '{
        "max_cubic_feet": 30000,
        "current_utilization": 45.2,
        "max_pallets": 150,
        "max_sku_count": 5000
    }'::jsonb,
    '{
        "monday": {"open": "09:00", "close": "17:00"},
        "tuesday": {"open": "09:00", "close": "17:00"},
        "wednesday": {"open": "09:00", "close": "17:00"},
        "thursday": {"open": "09:00", "close": "17:00"},
        "friday": {"open": "09:00", "close": "17:00"},
        "timezone": "America/New_York"
    }'::jsonb,
    '[]'::jsonb,
    'Dedicated returns processing and inspection facility'
),

-- 3PL Partner Warehouse
(
    'WH-3PL-01',
    'Partner 3PL - Dallas',
    '3pl_warehouse',
    true,
    false,
    false,
    true,
    '{
        "street1": "555 Third Party Rd",
        "city": "Dallas",
        "state": "TX",
        "postal_code": "75201",
        "country": "US",
        "latitude": 32.7767,
        "longitude": -96.7970
    }'::jsonb,
    '{
        "phone": "+1-555-0500",
        "email": "dallas@3plpartner.com",
        "manager_name": "3PL Partner Operations"
    }'::jsonb,
    '{
        "max_cubic_feet": 50000,
        "current_utilization": 60.0,
        "max_pallets": 250
    }'::jsonb,
    '{
        "monday": {"open": "08:00", "close": "18:00"},
        "tuesday": {"open": "08:00", "close": "18:00"},
        "wednesday": {"open": "08:00", "close": "18:00"},
        "thursday": {"open": "08:00", "close": "18:00"},
        "friday": {"open": "08:00", "close": "18:00"},
        "timezone": "America/Chicago"
    }'::jsonb,
    '["ups_ground", "fedex_ground"]'::jsonb,
    'Third-party logistics partner warehouse for overflow'
);

-- Display results
SELECT
    code,
    name,
    type,
    is_primary,
    address->>'city' as city,
    address->>'state' as state
FROM warehouses
ORDER BY is_primary DESC, code;

-- Summary
DO $$
BEGIN
    RAISE NOTICE 'Seeded % warehouses', (SELECT COUNT(*) FROM warehouses);
END $$;
