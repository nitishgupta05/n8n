-- View: Dashboard Metrics
-- Description: Key performance indicators and metrics for the OMS/WMS dashboard

-- Drop existing views
DROP VIEW IF EXISTS v_dashboard_metrics CASCADE;
DROP VIEW IF EXISTS v_order_metrics CASCADE;
DROP VIEW IF EXISTS v_inventory_metrics CASCADE;
DROP VIEW IF EXISTS v_fulfillment_metrics CASCADE;

-- Order Metrics View
CREATE OR REPLACE VIEW v_order_metrics AS
SELECT
    -- Today's orders
    COUNT(*) FILTER (WHERE created_at::DATE = CURRENT_DATE) AS orders_today,
    SUM(total) FILTER (WHERE created_at::DATE = CURRENT_DATE) AS revenue_today,

    -- This week's orders
    COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('week', CURRENT_DATE)) AS orders_this_week,
    SUM(total) FILTER (WHERE created_at >= DATE_TRUNC('week', CURRENT_DATE)) AS revenue_this_week,

    -- This month's orders
    COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('month', CURRENT_DATE)) AS orders_this_month,
    SUM(total) FILTER (WHERE created_at >= DATE_TRUNC('month', CURRENT_DATE)) AS revenue_this_month,

    -- This year's orders
    COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('year', CURRENT_DATE)) AS orders_this_year,
    SUM(total) FILTER (WHERE created_at >= DATE_TRUNC('year', CURRENT_DATE)) AS revenue_this_year,

    -- Status breakdown
    COUNT(*) FILTER (WHERE status = 'pending') AS orders_pending,
    COUNT(*) FILTER (WHERE status = 'processing') AS orders_processing,
    COUNT(*) FILTER (WHERE status IN ('awaiting_fulfillment', 'partially_fulfilled')) AS orders_awaiting_fulfillment,
    COUNT(*) FILTER (WHERE status IN ('shipped', 'partially_shipped')) AS orders_shipped,
    COUNT(*) FILTER (WHERE status = 'delivered') AS orders_delivered,
    COUNT(*) FILTER (WHERE status = 'cancelled') AS orders_cancelled,

    -- Payment status
    COUNT(*) FILTER (WHERE payment_status = 'unpaid') AS orders_unpaid,
    COUNT(*) FILTER (WHERE payment_status = 'paid') AS orders_paid,

    -- Average order value
    AVG(total) AS average_order_value,
    AVG(total) FILTER (WHERE created_at::DATE = CURRENT_DATE) AS aov_today,
    AVG(total) FILTER (WHERE created_at >= DATE_TRUNC('month', CURRENT_DATE)) AS aov_this_month
FROM orders
WHERE deleted_at IS NULL;

COMMENT ON VIEW v_order_metrics IS 'Order statistics and KPIs for dashboard';

-- Inventory Metrics View
CREATE OR REPLACE VIEW v_inventory_metrics AS
SELECT
    -- Total inventory counts
    COUNT(DISTINCT product_id) AS total_products,
    COUNT(*) AS total_inventory_records,
    COUNT(DISTINCT warehouse_id) AS warehouses_in_use,

    -- Quantity metrics
    SUM(quantity_on_hand) AS total_quantity_on_hand,
    SUM(quantity_available) AS total_quantity_available,
    SUM(quantity_reserved) AS total_quantity_reserved,
    SUM(quantity_allocated) AS total_quantity_allocated,
    SUM(quantity_on_order) AS total_quantity_on_order,
    SUM(quantity_damaged) AS total_quantity_damaged,

    -- Value metrics
    SUM(total_value) AS total_inventory_value,
    AVG(unit_cost) AS average_unit_cost,

    -- Stock status
    COUNT(*) FILTER (WHERE quantity_available <= 0) AS out_of_stock_count,
    COUNT(*) FILTER (WHERE quantity_available <= reorder_point AND quantity_available > 0) AS low_stock_count,
    COUNT(*) FILTER (WHERE quantity_available > reorder_point) AS in_stock_count,

    -- Alerts
    COUNT(*) FILTER (WHERE is_below_reorder_point) AS items_below_reorder_point,
    COUNT(*) FILTER (WHERE expiration_date IS NOT NULL AND expiration_date <= CURRENT_DATE + INTERVAL '30 days') AS items_expiring_soon,
    COUNT(*) FILTER (WHERE next_count_date IS NOT NULL AND next_count_date <= CURRENT_DATE) AS cycle_counts_due

FROM inventory
WHERE deleted_at IS NULL AND status = 'available';

COMMENT ON VIEW v_inventory_metrics IS 'Inventory statistics and stock levels for dashboard';

-- Fulfillment Metrics View
CREATE OR REPLACE VIEW v_fulfillment_metrics AS
SELECT
    -- Shipment counts
    COUNT(*) AS total_shipments,
    COUNT(*) FILTER (WHERE created_at::DATE = CURRENT_DATE) AS shipments_today,
    COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('week', CURRENT_DATE)) AS shipments_this_week,
    COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('month', CURRENT_DATE)) AS shipments_this_month,

    -- Status breakdown
    COUNT(*) FILTER (WHERE status = 'pending') AS shipments_pending,
    COUNT(*) FILTER (WHERE status = 'ready_to_ship') AS shipments_ready,
    COUNT(*) FILTER (WHERE status IN ('in_transit', 'out_for_delivery')) AS shipments_in_transit,
    COUNT(*) FILTER (WHERE status = 'delivered') AS shipments_delivered,

    -- Performance metrics
    AVG(days_in_transit) FILTER (WHERE status = 'delivered') AS avg_transit_days,
    COUNT(*) FILTER (WHERE is_on_time = true) AS on_time_deliveries,
    COUNT(*) FILTER (WHERE is_delayed = true) AS delayed_deliveries,
    ROUND(
        COUNT(*) FILTER (WHERE is_on_time = true)::NUMERIC /
        NULLIF(COUNT(*) FILTER (WHERE status = 'delivered'), 0) * 100,
        2
    ) AS on_time_percentage,

    -- Delivery attempts
    SUM(delivery_attempts) AS total_delivery_attempts,
    COUNT(*) FILTER (WHERE delivery_attempts > 1) AS multiple_attempt_shipments,

    -- Exceptions
    COUNT(*) FILTER (WHERE exception_occurred = true) AS shipments_with_exceptions,
    COUNT(*) FILTER (WHERE on_hold = true) AS shipments_on_hold

FROM shipments
WHERE cancelled_at IS NULL;

COMMENT ON VIEW v_fulfillment_metrics IS 'Fulfillment and shipping performance metrics';

-- Combined Dashboard Metrics View
CREATE OR REPLACE VIEW v_dashboard_metrics AS
SELECT
    -- Current timestamp
    NOW() AS generated_at,

    -- Order metrics
    (SELECT row_to_json(v_order_metrics.*) FROM v_order_metrics) AS order_metrics,

    -- Inventory metrics
    (SELECT row_to_json(v_inventory_metrics.*) FROM v_inventory_metrics) AS inventory_metrics,

    -- Fulfillment metrics
    (SELECT row_to_json(v_fulfillment_metrics.*) FROM v_fulfillment_metrics) AS fulfillment_metrics,

    -- Additional aggregates
    (
        SELECT jsonb_build_object(
            'total_customers', COUNT(*),
            'active_customers', COUNT(*) FILTER (WHERE status = 'active'),
            'new_customers_this_month', COUNT(*) FILTER (WHERE created_at >= DATE_TRUNC('month', CURRENT_DATE))
        )
        FROM customers
        WHERE deleted_at IS NULL
    ) AS customer_metrics,

    (
        SELECT jsonb_build_object(
            'active_backorders', COUNT(*),
            'total_backordered_quantity', SUM(quantity_remaining),
            'backorders_pending', COUNT(*) FILTER (WHERE status = 'pending'),
            'backorders_awaiting_stock', COUNT(*) FILTER (WHERE status = 'awaiting_stock')
        )
        FROM backorders
        WHERE status IN ('pending', 'awaiting_stock', 'partially_fulfilled')
    ) AS backorder_metrics,

    (
        SELECT jsonb_build_object(
            'pending_returns', COUNT(*) FILTER (WHERE status = 'pending_approval'),
            'active_returns', COUNT(*) FILTER (WHERE status IN ('approved', 'in_transit', 'received', 'inspecting')),
            'returns_this_month', COUNT(*) FILTER (WHERE requested_at >= DATE_TRUNC('month', CURRENT_DATE)),
            'total_refund_amount_pending', SUM(refund_amount) FILTER (WHERE refund_processed = false)
        )
        FROM returns
        WHERE cancelled_at IS NULL
    ) AS return_metrics,

    (
        SELECT jsonb_build_object(
            'active_pos', COUNT(*) FILTER (WHERE status IN ('sent_to_supplier', 'acknowledged', 'in_production', 'ready_to_ship')),
            'pending_approval', COUNT(*) FILTER (WHERE status = 'pending_approval'),
            'partially_received', COUNT(*) FILTER (WHERE status = 'partially_received'),
            'overdue_pos', COUNT(*) FILTER (WHERE expected_delivery_date < CURRENT_DATE AND status NOT IN ('received', 'completed', 'cancelled'))
        )
        FROM purchase_orders
    ) AS purchase_order_metrics;

COMMENT ON VIEW v_dashboard_metrics IS 'Consolidated dashboard metrics combining all KPIs';
