-- Seed Data: Customers
-- Description: Sample customer data for testing

INSERT INTO customers (
    customer_number,
    email,
    phone,
    type,
    status,
    first_name,
    last_name,
    company_name,
    default_billing_address,
    default_shipping_address,
    payment_terms,
    credit_limit,
    marketing_opt_in,
    loyalty_tier,
    notes
) VALUES
-- Retail Customers
(
    'CUST-10001',
    'john.doe@example.com',
    '+1-555-1001',
    'retail',
    'active',
    'John',
    'Doe',
    NULL,
    '{
        "name": "John Doe",
        "street1": "123 Main St",
        "street2": "Apt 4B",
        "city": "New York",
        "state": "NY",
        "postal_code": "10001",
        "country": "US",
        "phone": "+1-555-1001",
        "is_residential": true
    }'::jsonb,
    '{
        "name": "John Doe",
        "street1": "123 Main St",
        "street2": "Apt 4B",
        "city": "New York",
        "state": "NY",
        "postal_code": "10001",
        "country": "US",
        "phone": "+1-555-1001",
        "is_residential": true
    }'::jsonb,
    'prepaid',
    NULL,
    true,
    'gold',
    'VIP customer - excellent purchase history'
),
(
    'CUST-10002',
    'jane.smith@example.com',
    '+1-555-1002',
    'retail',
    'active',
    'Jane',
    'Smith',
    NULL,
    '{
        "name": "Jane Smith",
        "street1": "456 Oak Avenue",
        "city": "Los Angeles",
        "state": "CA",
        "postal_code": "90001",
        "country": "US",
        "phone": "+1-555-1002",
        "is_residential": true
    }'::jsonb,
    '{
        "name": "Jane Smith",
        "street1": "456 Oak Avenue",
        "city": "Los Angeles",
        "state": "CA",
        "postal_code": "90001",
        "country": "US",
        "phone": "+1-555-1002",
        "is_residential": true
    }'::jsonb,
    'prepaid',
    NULL,
    true,
    'silver',
    'Regular customer'
),
(
    'CUST-10003',
    'bob.wilson@example.com',
    '+1-555-1003',
    'retail',
    'active',
    'Bob',
    'Wilson',
    NULL,
    '{
        "name": "Bob Wilson",
        "street1": "789 Elm Street",
        "city": "Chicago",
        "state": "IL",
        "postal_code": "60601",
        "country": "US",
        "phone": "+1-555-1003",
        "is_residential": true
    }'::jsonb,
    '{
        "name": "Bob Wilson",
        "street1": "789 Elm Street",
        "city": "Chicago",
        "state": "IL",
        "postal_code": "60601",
        "country": "US",
        "phone": "+1-555-1003",
        "is_residential": true
    }'::jsonb,
    'prepaid',
    NULL,
    false,
    'bronze',
    'New customer'
),

-- B2B/Wholesale Customers
(
    'CUST-20001',
    'purchasing@acmecorp.com',
    '+1-555-2001',
    'b2b',
    'active',
    'Sarah',
    'Johnson',
    'Acme Corporation',
    '{
        "name": "Acme Corporation",
        "street1": "100 Business Park Dr",
        "city": "New York",
        "state": "NY",
        "postal_code": "10005",
        "country": "US",
        "phone": "+1-555-2001",
        "is_residential": false
    }'::jsonb,
    '{
        "name": "Acme Corporation Warehouse",
        "street1": "200 Distribution Center Rd",
        "city": "Newark",
        "state": "NJ",
        "postal_code": "07102",
        "country": "US",
        "phone": "+1-555-2002",
        "is_residential": false
    }'::jsonb,
    'net_30',
    50000.00,
    true,
    NULL,
    'Major B2B account - Net 30 payment terms approved'
),
(
    'CUST-20002',
    'orders@techsolutions.com',
    '+1-555-2003',
    'b2b',
    'active',
    'Michael',
    'Chen',
    'Tech Solutions Inc',
    '{
        "name": "Tech Solutions Inc",
        "street1": "500 Silicon Valley Blvd",
        "city": "San Jose",
        "state": "CA",
        "postal_code": "95110",
        "country": "US",
        "phone": "+1-555-2003",
        "is_residential": false
    }'::jsonb,
    '{
        "name": "Tech Solutions Inc",
        "street1": "500 Silicon Valley Blvd",
        "city": "San Jose",
        "state": "CA",
        "postal_code": "95110",
        "country": "US",
        "phone": "+1-555-2003",
        "is_residential": false
    }'::jsonb,
    'net_45',
    75000.00,
    false,
    NULL,
    'B2B customer - volume discounts applied'
),

-- Wholesale/Distributor
(
    'CUST-30001',
    'buyer@megamart.com',
    '+1-555-3001',
    'distributor',
    'active',
    'Emily',
    'Rodriguez',
    'MegaMart Distribution',
    '{
        "name": "MegaMart Distribution",
        "street1": "1000 Retail Plaza",
        "city": "Dallas",
        "state": "TX",
        "postal_code": "75201",
        "country": "US",
        "phone": "+1-555-3001",
        "is_residential": false
    }'::jsonb,
    '{
        "name": "MegaMart Distribution Center",
        "street1": "2000 Logistics Way",
        "city": "Fort Worth",
        "state": "TX",
        "postal_code": "76102",
        "country": "US",
        "phone": "+1-555-3002",
        "is_residential": false
    }'::jsonb,
    'net_60',
    100000.00,
    false,
    NULL,
    'Major distributor - special pricing tier'
),

-- Inactive/Suspended Customer (for testing)
(
    'CUST-10099',
    'suspended@example.com',
    '+1-555-9999',
    'retail',
    'suspended',
    'Test',
    'Suspended',
    NULL,
    '{
        "name": "Test Suspended",
        "street1": "999 Test St",
        "city": "Test City",
        "state": "NY",
        "postal_code": "10000",
        "country": "US",
        "is_residential": true
    }'::jsonb,
    '{
        "name": "Test Suspended",
        "street1": "999 Test St",
        "city": "Test City",
        "state": "NY",
        "postal_code": "10000",
        "country": "US",
        "is_residential": true
    }'::jsonb,
    'prepaid',
    NULL,
    false,
    NULL,
    'Test account - suspended for testing workflows'
);

-- Update some customer metrics for realism
UPDATE customers
SET
    lifetime_value = CASE customer_number
        WHEN 'CUST-10001' THEN 5432.10
        WHEN 'CUST-10002' THEN 2876.50
        WHEN 'CUST-10003' THEN 421.99
        WHEN 'CUST-20001' THEN 45678.90
        WHEN 'CUST-20002' THEN 32145.75
        WHEN 'CUST-30001' THEN 98765.40
        ELSE 0.00
    END,
    total_orders = CASE customer_number
        WHEN 'CUST-10001' THEN 15
        WHEN 'CUST-10002' THEN 8
        WHEN 'CUST-10003' THEN 2
        WHEN 'CUST-20001' THEN 42
        WHEN 'CUST-20002' THEN 28
        WHEN 'CUST-30001' THEN 67
        ELSE 0
    END,
    total_spent = CASE customer_number
        WHEN 'CUST-10001' THEN 5432.10
        WHEN 'CUST-10002' THEN 2876.50
        WHEN 'CUST-10003' THEN 421.99
        WHEN 'CUST-20001' THEN 45678.90
        WHEN 'CUST-20002' THEN 32145.75
        WHEN 'CUST-30001' THEN 98765.40
        ELSE 0.00
    END;

UPDATE customers
SET average_order_value = CASE
    WHEN total_orders > 0 THEN total_spent / total_orders
    ELSE 0.00
END;

-- Display results
SELECT
    customer_number,
    email,
    type,
    status,
    COALESCE(first_name || ' ' || last_name, company_name) as name,
    total_orders,
    total_spent,
    loyalty_tier
FROM customers
ORDER BY customer_number;

-- Summary
DO $$
BEGIN
    RAISE NOTICE 'Seeded % customers', (SELECT COUNT(*) FROM customers);
    RAISE NOTICE '  - Retail: %', (SELECT COUNT(*) FROM customers WHERE type = 'retail');
    RAISE NOTICE '  - B2B: %', (SELECT COUNT(*) FROM customers WHERE type = 'b2b');
    RAISE NOTICE '  - Distributor: %', (SELECT COUNT(*) FROM customers WHERE type = 'distributor');
END $$;
