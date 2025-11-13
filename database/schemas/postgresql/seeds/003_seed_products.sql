-- Seed Data: Products
-- Description: Sample product catalog data for testing

INSERT INTO products (
    sku,
    upc,
    name,
    slug,
    description,
    short_description,
    type,
    status,
    brand,
    manufacturer,
    category,
    subcategory,
    tags,
    cost,
    price,
    msrp,
    wholesale_price,
    dimensions,
    track_inventory,
    manage_stock,
    allow_backorder,
    low_stock_threshold,
    reorder_point,
    reorder_quantity,
    images,
    is_shippable,
    requires_shipping,
    shipping_class,
    country_of_origin
) VALUES
-- Electronics Category
(
    'TECH-LAPTOP-001',
    '012345678901',
    'Professional Laptop 15.6" - Core i7',
    'professional-laptop-156-core-i7',
    'High-performance laptop with Intel Core i7 processor, 16GB RAM, 512GB SSD. Perfect for professionals and power users.',
    '15.6" laptop with Core i7, 16GB RAM, 512GB SSD',
    'physical',
    'active',
    'TechPro',
    'TechPro Manufacturing',
    'Electronics',
    'Computers',
    '["laptop", "computers", "electronics", "business"]'::jsonb,
    650.00,
    1299.99,
    1499.99,
    899.99,
    '{"length": 14.5, "width": 9.8, "height": 0.8, "unit": "inches", "weight": 4.2, "weight_unit": "pounds"}'::jsonb,
    true,
    true,
    false,
    5,
    10,
    20,
    '[
        {"url": "https://example.com/images/laptop-001-1.jpg", "alt": "Laptop front view", "position": 1, "is_primary": true},
        {"url": "https://example.com/images/laptop-001-2.jpg", "alt": "Laptop side view", "position": 2}
    ]'::jsonb,
    true,
    true,
    'standard',
    'US'
),
(
    'TECH-MOUSE-001',
    '012345678902',
    'Wireless Ergonomic Mouse',
    'wireless-ergonomic-mouse',
    'Comfortable wireless mouse with ergonomic design. 6 programmable buttons, 3200 DPI, compatible with Windows and Mac.',
    'Wireless ergonomic mouse with 6 buttons',
    'physical',
    'active',
    'TechPro',
    'TechPro Manufacturing',
    'Electronics',
    'Accessories',
    '["mouse", "wireless", "computer-accessories"]'::jsonb,
    12.00,
    39.99,
    49.99,
    25.99,
    '{"length": 5.0, "width": 3.0, "height": 2.5, "unit": "inches", "weight": 0.3, "weight_unit": "pounds"}'::jsonb,
    true,
    true,
    true,
    20,
    30,
    100,
    '[
        {"url": "https://example.com/images/mouse-001.jpg", "alt": "Wireless mouse", "position": 1, "is_primary": true}
    ]'::jsonb,
    true,
    true,
    'small_parcel',
    'CN'
),
(
    'TECH-HDMI-001',
    '012345678903',
    'HDMI Cable 6ft - 4K Compatible',
    'hdmi-cable-6ft-4k',
    'Premium HDMI cable supporting 4K resolution at 60Hz. Gold-plated connectors, braided cable design.',
    'HDMI cable 6ft, 4K @ 60Hz',
    'physical',
    'active',
    'CableMax',
    'CableMax Inc',
    'Electronics',
    'Cables',
    '["cables", "hdmi", "video"]'::jsonb,
    3.50,
    14.99,
    19.99,
    9.99,
    '{"length": 8.0, "width": 6.0, "height": 1.0, "unit": "inches", "weight": 0.25, "weight_unit": "pounds"}'::jsonb,
    true,
    true,
    true,
    50,
    100,
    500,
    '[
        {"url": "https://example.com/images/hdmi-001.jpg", "alt": "HDMI Cable", "position": 1, "is_primary": true}
    ]'::jsonb,
    true,
    true,
    'small_parcel',
    'CN'
),

-- Home & Garden Category
(
    'HOME-CHAIR-001',
    '012345678904',
    'Executive Office Chair - Leather',
    'executive-office-chair-leather',
    'Premium leather executive chair with lumbar support, adjustable height, and 360-degree swivel. Weight capacity 300 lbs.',
    'Executive leather office chair with lumbar support',
    'physical',
    'active',
    'ComfortPlus',
    'ComfortPlus Furniture',
    'Home & Garden',
    'Furniture',
    '["furniture", "office", "chair"]'::jsonb,
    125.00,
    349.99,
    399.99,
    229.99,
    '{"length": 28.0, "width": 28.0, "height": 48.0, "unit": "inches", "weight": 45.0, "weight_unit": "pounds"}'::jsonb,
    true,
    true,
    false,
    3,
    5,
    10,
    '[
        {"url": "https://example.com/images/chair-001-1.jpg", "alt": "Office chair front", "position": 1, "is_primary": true},
        {"url": "https://example.com/images/chair-001-2.jpg", "alt": "Office chair side", "position": 2}
    ]'::jsonb,
    true,
    true,
    'oversized',
    'US'
),
(
    'HOME-LAMP-001',
    '012345678905',
    'LED Desk Lamp - Adjustable',
    'led-desk-lamp-adjustable',
    'Modern LED desk lamp with touch controls, adjustable brightness, and flexible arm. Energy efficient.',
    'Adjustable LED desk lamp with touch controls',
    'physical',
    'active',
    'BrightLight',
    'BrightLight Industries',
    'Home & Garden',
    'Lighting',
    '["lighting", "desk", "led"]'::jsonb,
    15.00,
    49.99,
    59.99,
    32.99,
    '{"length": 12.0, "width": 8.0, "height": 18.0, "unit": "inches", "weight": 2.5, "weight_unit": "pounds"}'::jsonb,
    true,
    true,
    true,
    15,
    25,
    50,
    '[
        {"url": "https://example.com/images/lamp-001.jpg", "alt": "LED desk lamp", "position": 1, "is_primary": true}
    ]'::jsonb,
    true,
    true,
    'standard',
    'CN'
),

-- Apparel Category
(
    'APRL-TSHIRT-001',
    '012345678906',
    'Premium Cotton T-Shirt - Navy Blue',
    'premium-cotton-tshirt-navy',
    '100% premium cotton t-shirt. Preshrunk, soft fabric. Available in multiple sizes.',
    'Premium cotton t-shirt in navy blue',
    'physical',
    'active',
    'FashionFit',
    'FashionFit Apparel',
    'Apparel',
    'T-Shirts',
    '["clothing", "tshirt", "casual"]'::jsonb,
    8.00,
    24.99,
    29.99,
    16.99,
    '{"length": 10.0, "width": 8.0, "height": 1.0, "unit": "inches", "weight": 0.4, "weight_unit": "pounds"}'::jsonb,
    true,
    true,
    true,
    25,
    50,
    200,
    '[
        {"url": "https://example.com/images/tshirt-001.jpg", "alt": "Navy blue t-shirt", "position": 1, "is_primary": true}
    ]'::jsonb,
    true,
    true,
    'small_parcel',
    'BD'
),

-- Digital Products
(
    'SOFT-LICENSE-001',
    NULL,
    'Business Software License - Annual',
    'business-software-license-annual',
    'Annual license for business productivity software. Includes all updates and premium support.',
    'Business software annual license',
    'digital',
    'active',
    'SoftwareCo',
    'SoftwareCo Inc',
    'Software',
    'Productivity',
    '["software", "license", "digital"]'::jsonb,
    50.00,
    199.99,
    249.99,
    149.99,
    NULL,
    false,
    false,
    false,
    NULL,
    NULL,
    NULL,
    '[
        {"url": "https://example.com/images/software-icon.jpg", "alt": "Software icon", "position": 1, "is_primary": true}
    ]'::jsonb,
    false,
    false,
    NULL,
    NULL
),

-- Bundle Product
(
    'BNDL-STARTER-001',
    NULL,
    'Home Office Starter Bundle',
    'home-office-starter-bundle',
    'Everything you need to set up your home office. Includes desk lamp, wireless mouse, HDMI cable, and more.',
    'Complete home office starter bundle',
    'bundle',
    'active',
    'OfficePro',
    'Various',
    'Bundles',
    'Office',
    '["bundle", "office", "starter-kit"]'::jsonb,
    45.00,
    129.99,
    159.99,
    89.99,
    '{"length": 14.0, "width": 12.0, "height": 8.0, "unit": "inches", "weight": 5.0, "weight_unit": "pounds"}'::jsonb,
    true,
    true,
    false,
    5,
    10,
    25,
    '[
        {"url": "https://example.com/images/bundle-001.jpg", "alt": "Office bundle", "position": 1, "is_primary": true}
    ]'::jsonb,
    true,
    true,
    'standard',
    'US'
),

-- Out of Stock Product (for testing)
(
    'TEST-OOS-001',
    '012345678999',
    'Test Product - Out of Stock',
    'test-product-out-of-stock',
    'This product is used for testing out-of-stock and backorder workflows.',
    'Test product for OOS scenarios',
    'physical',
    'out_of_stock',
    'TestBrand',
    'Test Manufacturer',
    'Test',
    'Test',
    '["test"]'::jsonb,
    10.00,
    29.99,
    34.99,
    19.99,
    '{"length": 6.0, "width": 4.0, "height": 2.0, "unit": "inches", "weight": 1.0, "weight_unit": "pounds"}'::jsonb,
    true,
    true,
    true,
    5,
    10,
    50,
    '[]'::jsonb,
    true,
    true,
    'standard',
    'US'
);

-- Update bundle items for the bundle product
UPDATE products
SET bundle_items = '[
    {"product_id": "' || (SELECT id FROM products WHERE sku = 'HOME-LAMP-001') || '", "sku": "HOME-LAMP-001", "quantity": 1},
    {"product_id": "' || (SELECT id FROM products WHERE sku = 'TECH-MOUSE-001') || '", "sku": "TECH-MOUSE-001", "quantity": 1},
    {"product_id": "' || (SELECT id FROM products WHERE sku = 'TECH-HDMI-001') || '", "sku": "TECH-HDMI-001", "quantity": 2}
]'::jsonb
WHERE sku = 'BNDL-STARTER-001';

-- Display results
SELECT
    sku,
    name,
    type,
    status,
    category,
    price,
    cost,
    track_inventory
FROM products
ORDER BY category, sku;

-- Summary
DO $$
BEGIN
    RAISE NOTICE 'Seeded % products', (SELECT COUNT(*) FROM products);
    RAISE NOTICE '  - Physical: %', (SELECT COUNT(*) FROM products WHERE type = 'physical');
    RAISE NOTICE '  - Digital: %', (SELECT COUNT(*) FROM products WHERE type = 'digital');
    RAISE NOTICE '  - Bundles: %', (SELECT COUNT(*) FROM products WHERE type = 'bundle');
    RAISE NOTICE '';
    RAISE NOTICE 'Categories:';
    RAISE NOTICE '  - Electronics: %', (SELECT COUNT(*) FROM products WHERE category = 'Electronics');
    RAISE NOTICE '  - Home & Garden: %', (SELECT COUNT(*) FROM products WHERE category = 'Home & Garden');
    RAISE NOTICE '  - Apparel: %', (SELECT COUNT(*) FROM products WHERE category = 'Apparel');
END $$;
