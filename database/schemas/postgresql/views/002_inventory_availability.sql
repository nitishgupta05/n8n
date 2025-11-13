-- View: Inventory Availability
-- Description: Product availability across all warehouses with rollup totals

DROP VIEW IF EXISTS v_inventory_availability CASCADE;
DROP VIEW IF EXISTS v_product_availability_summary CASCADE;
DROP VIEW IF EXISTS v_low_stock_alerts CASCADE;

-- Detailed Inventory Availability by Warehouse
CREATE OR REPLACE VIEW v_inventory_availability AS
SELECT
    p.id AS product_id,
    p.sku,
    p.name AS product_name,
    p.brand,
    p.category,
    p.status AS product_status,
    p.track_inventory,
    p.allow_backorder,

    w.id AS warehouse_id,
    w.code AS warehouse_code,
    w.name AS warehouse_name,
    w.is_active AS warehouse_active,

    i.id AS inventory_id,
    i.quantity_on_hand,
    i.quantity_available,
    i.quantity_reserved,
    i.quantity_allocated,
    i.quantity_on_order,
    i.quantity_committed,
    i.quantity_damaged,
    i.quantity_quarantine,

    i.status AS inventory_status,
    i.lot_number,
    i.expiration_date,
    i.primary_bin_location,

    i.reorder_point,
    i.reorder_quantity,
    i.safety_stock,
    i.is_below_reorder_point,
    i.is_out_of_stock,
    i.is_low_stock,

    i.unit_cost,
    i.total_value,

    i.last_counted_at,
    i.next_count_date,

    -- Calculated fields
    CASE
        WHEN i.quantity_available > i.reorder_point THEN 'in_stock'
        WHEN i.quantity_available > 0 AND i.quantity_available <= i.reorder_point THEN 'low_stock'
        WHEN i.quantity_available <= 0 AND i.quantity_on_order > 0 THEN 'backordered'
        ELSE 'out_of_stock'
    END AS stock_status,

    CASE
        WHEN i.expiration_date IS NOT NULL AND i.expiration_date <= CURRENT_DATE THEN true
        ELSE false
    END AS is_expired,

    CASE
        WHEN i.expiration_date IS NOT NULL AND i.expiration_date <= CURRENT_DATE + INTERVAL '30 days' THEN true
        ELSE false
    END AS expiring_soon,

    -- Days until expiration
    CASE
        WHEN i.expiration_date IS NOT NULL THEN
            (i.expiration_date - CURRENT_DATE)::INTEGER
        ELSE NULL
    END AS days_until_expiration,

    -- Availability indicator for ordering
    CASE
        WHEN i.quantity_available > 0 THEN true
        WHEN p.allow_backorder = true THEN true
        ELSE false
    END AS can_order,

    i.updated_at AS inventory_last_updated

FROM products p
LEFT JOIN inventory i ON p.id = i.product_id
LEFT JOIN warehouses w ON i.warehouse_id = w.id
WHERE p.deleted_at IS NULL
    AND (i.deleted_at IS NULL OR i.deleted_at IS NOT NULL);

COMMENT ON VIEW v_inventory_availability IS 'Detailed product inventory availability across all warehouses';

-- Product Availability Summary (aggregated across warehouses)
CREATE OR REPLACE VIEW v_product_availability_summary AS
SELECT
    p.id AS product_id,
    p.sku,
    p.name AS product_name,
    p.brand,
    p.category,
    p.subcategory,
    p.status AS product_status,
    p.price,
    p.cost,
    p.track_inventory,
    p.allow_backorder,

    -- Aggregated quantities across all warehouses
    COALESCE(SUM(i.quantity_on_hand), 0) AS total_quantity_on_hand,
    COALESCE(SUM(i.quantity_available), 0) AS total_quantity_available,
    COALESCE(SUM(i.quantity_reserved), 0) AS total_quantity_reserved,
    COALESCE(SUM(i.quantity_allocated), 0) AS total_quantity_allocated,
    COALESCE(SUM(i.quantity_on_order), 0) AS total_quantity_on_order,
    COALESCE(SUM(i.quantity_committed), 0) AS total_quantity_committed,
    COALESCE(SUM(i.quantity_damaged), 0) AS total_quantity_damaged,

    -- Number of warehouses stocking this product
    COUNT(DISTINCT i.warehouse_id) FILTER (WHERE i.quantity_on_hand > 0) AS warehouses_in_stock,
    COUNT(DISTINCT i.warehouse_id) AS total_warehouses,

    -- Total value
    COALESCE(SUM(i.total_value), 0) AS total_inventory_value,
    AVG(i.unit_cost) AS average_unit_cost,

    -- Stock status flags
    BOOL_OR(i.is_below_reorder_point) AS is_below_reorder_point_anywhere,
    BOOL_OR(i.is_out_of_stock) AS is_out_of_stock_anywhere,
    BOOL_AND(i.is_out_of_stock) AS is_out_of_stock_everywhere,

    -- Overall stock status
    CASE
        WHEN COALESCE(SUM(i.quantity_available), 0) > 0 THEN 'in_stock'
        WHEN COALESCE(SUM(i.quantity_on_order), 0) > 0 THEN 'backordered'
        WHEN p.allow_backorder = true THEN 'backorder_allowed'
        ELSE 'out_of_stock'
    END AS overall_stock_status,

    -- Availability
    CASE
        WHEN COALESCE(SUM(i.quantity_available), 0) > 0 THEN true
        WHEN p.allow_backorder = true THEN true
        ELSE false
    END AS is_available_for_order,

    -- Potential quantity (available + on order)
    COALESCE(SUM(i.quantity_available), 0) + COALESCE(SUM(i.quantity_on_order), 0) AS potential_quantity,

    -- Expiration tracking
    MIN(i.expiration_date) FILTER (WHERE i.expiration_date IS NOT NULL) AS earliest_expiration_date,
    COUNT(*) FILTER (
        WHERE i.expiration_date IS NOT NULL
        AND i.expiration_date <= CURRENT_DATE + INTERVAL '30 days'
    ) AS expiring_lots_count,

    p.updated_at AS product_last_updated

FROM products p
LEFT JOIN inventory i ON p.id = i.product_id AND i.deleted_at IS NULL
WHERE p.deleted_at IS NULL
GROUP BY p.id;

COMMENT ON VIEW v_product_availability_summary IS 'Product availability summary aggregated across all warehouses';

-- Low Stock Alerts View
CREATE OR REPLACE VIEW v_low_stock_alerts AS
SELECT
    p.id AS product_id,
    p.sku,
    p.name AS product_name,
    p.brand,
    p.category,

    w.id AS warehouse_id,
    w.code AS warehouse_code,
    w.name AS warehouse_name,

    i.quantity_available,
    i.reorder_point,
    i.reorder_quantity,
    i.quantity_on_order,
    i.safety_stock,

    -- Alert severity
    CASE
        WHEN i.quantity_available <= 0 THEN 'critical'
        WHEN i.quantity_available <= (i.safety_stock / 2) THEN 'high'
        WHEN i.quantity_available <= i.safety_stock THEN 'medium'
        WHEN i.quantity_available <= i.reorder_point THEN 'low'
        ELSE 'normal'
    END AS alert_severity,

    -- Recommended order quantity
    GREATEST(i.reorder_quantity, i.reorder_point + i.safety_stock - i.quantity_available - i.quantity_on_order) AS recommended_order_quantity,

    -- Days of stock remaining (approximate based on velocity)
    CASE
        WHEN i.velocity_category = 'fast' THEN ROUND(i.quantity_available / NULLIF(i.turn_rate, 0) * 365)
        WHEN i.velocity_category = 'medium' THEN ROUND(i.quantity_available / NULLIF(i.turn_rate, 0) * 365)
        WHEN i.velocity_category = 'slow' THEN ROUND(i.quantity_available / NULLIF(i.turn_rate, 0) * 365)
        ELSE NULL
    END AS estimated_days_of_stock,

    i.velocity_category,
    i.abc_classification,
    i.last_counted_at,

    -- Has pending PO?
    i.quantity_on_order > 0 AS has_pending_po,

    -- Active backorders for this product
    (
        SELECT COUNT(*)
        FROM backorders b
        WHERE b.product_id = p.id
        AND b.warehouse_id = w.id
        AND b.status IN ('pending', 'awaiting_stock')
    ) AS active_backorders,

    i.alert_flags,
    i.updated_at

FROM inventory i
INNER JOIN products p ON i.product_id = p.id
INNER JOIN warehouses w ON i.warehouse_id = w.id
WHERE i.deleted_at IS NULL
    AND p.deleted_at IS NULL
    AND w.is_active = true
    AND p.track_inventory = true
    AND (
        i.is_below_reorder_point = true
        OR i.is_out_of_stock = true
        OR i.is_low_stock = true
    )
ORDER BY
    CASE
        WHEN i.quantity_available <= 0 THEN 1
        WHEN i.quantity_available <= (i.safety_stock / 2) THEN 2
        WHEN i.quantity_available <= i.safety_stock THEN 3
        ELSE 4
    END,
    i.quantity_available ASC;

COMMENT ON VIEW v_low_stock_alerts IS 'Products requiring reorder with alert severity and recommendations';

-- Expiring Inventory View
CREATE OR REPLACE VIEW v_expiring_inventory AS
SELECT
    p.id AS product_id,
    p.sku,
    p.name AS product_name,

    w.id AS warehouse_id,
    w.code AS warehouse_code,
    w.name AS warehouse_name,

    i.lot_number,
    i.batch_number,
    i.expiration_date,
    i.quantity_on_hand,
    i.quantity_available,

    (i.expiration_date - CURRENT_DATE)::INTEGER AS days_until_expiration,

    CASE
        WHEN i.expiration_date <= CURRENT_DATE THEN 'expired'
        WHEN i.expiration_date <= CURRENT_DATE + INTERVAL '7 days' THEN 'critical'
        WHEN i.expiration_date <= CURRENT_DATE + INTERVAL '30 days' THEN 'warning'
        ELSE 'normal'
    END AS expiration_status,

    i.unit_cost,
    i.total_value,
    i.primary_bin_location,

    i.updated_at

FROM inventory i
INNER JOIN products p ON i.product_id = p.id
INNER JOIN warehouses w ON i.warehouse_id = w.id
WHERE i.deleted_at IS NULL
    AND p.deleted_at IS NULL
    AND i.expiration_date IS NOT NULL
    AND i.expiration_date <= CURRENT_DATE + INTERVAL '90 days'
    AND i.quantity_on_hand > 0
ORDER BY i.expiration_date ASC;

COMMENT ON VIEW v_expiring_inventory IS 'Inventory approaching expiration date';
