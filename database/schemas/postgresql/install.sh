#!/bin/bash

# OMS/WMS Database Installation Script
# This script will create all tables, views, and optionally seed test data

set -e  # Exit on error

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Default values
DB_NAME="oms_wms"
DB_USER="postgres"
DB_HOST="localhost"
DB_PORT="5432"
SEED_DATA=false
DROP_EXISTING=false

# Parse command line arguments
while [[ $# -gt 0 ]]; do
    case $1 in
        -d|--database)
            DB_NAME="$2"
            shift 2
            ;;
        -u|--user)
            DB_USER="$2"
            shift 2
            ;;
        -h|--host)
            DB_HOST="$2"
            shift 2
            ;;
        -p|--port)
            DB_PORT="$2"
            shift 2
            ;;
        -s|--seed)
            SEED_DATA=true
            shift
            ;;
        --drop)
            DROP_EXISTING=true
            shift
            ;;
        --help)
            echo "Usage: $0 [OPTIONS]"
            echo ""
            echo "Options:"
            echo "  -d, --database NAME    Database name (default: oms_wms)"
            echo "  -u, --user USER        Database user (default: postgres)"
            echo "  -h, --host HOST        Database host (default: localhost)"
            echo "  -p, --port PORT        Database port (default: 5432)"
            echo "  -s, --seed             Load seed data after installation"
            echo "  --drop                 Drop existing database if it exists"
            echo "  --help                 Show this help message"
            echo ""
            echo "Example:"
            echo "  $0 --database oms_wms --seed"
            exit 0
            ;;
        *)
            echo -e "${RED}Unknown option: $1${NC}"
            exit 1
            ;;
    esac
done

# Get the directory where this script is located
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"

echo -e "${BLUE}╔═══════════════════════════════════════════════╗${NC}"
echo -e "${BLUE}║     OMS/WMS Database Installation Script     ║${NC}"
echo -e "${BLUE}╚═══════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${YELLOW}Configuration:${NC}"
echo -e "  Database: ${GREEN}$DB_NAME${NC}"
echo -e "  User:     ${GREEN}$DB_USER${NC}"
echo -e "  Host:     ${GREEN}$DB_HOST${NC}"
echo -e "  Port:     ${GREEN}$DB_PORT${NC}"
echo -e "  Seed:     ${GREEN}$SEED_DATA${NC}"
echo ""

# Connection string
PSQL_CMD="psql -U $DB_USER -h $DB_HOST -p $DB_PORT"

# Check if PostgreSQL is accessible
echo -e "${YELLOW}Checking PostgreSQL connection...${NC}"
if ! $PSQL_CMD -d postgres -c "SELECT 1;" > /dev/null 2>&1; then
    echo -e "${RED}Error: Cannot connect to PostgreSQL${NC}"
    echo -e "${RED}Please check your connection settings and credentials${NC}"
    exit 1
fi
echo -e "${GREEN}✓ Connected to PostgreSQL${NC}"
echo ""

# Drop database if requested
if [ "$DROP_EXISTING" = true ]; then
    echo -e "${YELLOW}Dropping existing database '$DB_NAME' if it exists...${NC}"
    $PSQL_CMD -d postgres -c "DROP DATABASE IF EXISTS $DB_NAME;" 2>/dev/null || true
    echo -e "${GREEN}✓ Database dropped${NC}"
    echo ""
fi

# Create database if it doesn't exist
echo -e "${YELLOW}Creating database '$DB_NAME' if it doesn't exist...${NC}"
$PSQL_CMD -d postgres -c "SELECT 1 FROM pg_database WHERE datname = '$DB_NAME';" | grep -q 1 || \
    $PSQL_CMD -d postgres -c "CREATE DATABASE $DB_NAME;"
echo -e "${GREEN}✓ Database ready${NC}"
echo ""

# Function to run SQL file
run_sql_file() {
    local file=$1
    local description=$2
    echo -e "${YELLOW}Running: ${description}${NC}"
    if $PSQL_CMD -d $DB_NAME -f "$file" > /dev/null 2>&1; then
        echo -e "${GREEN}✓ Success${NC}"
    else
        echo -e "${RED}✗ Failed${NC}"
        echo -e "${RED}Error running: $file${NC}"
        return 1
    fi
}

# Run migrations
echo -e "${BLUE}═══════════════════════════════════════════════${NC}"
echo -e "${BLUE}Running Migrations${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════${NC}"
echo ""

MIGRATION_FILES=(
    "001_create_warehouses.sql"
    "002_create_customers.sql"
    "003_create_products.sql"
    "004_create_orders.sql"
    "005_create_order_items.sql"
    "006_create_inventory.sql"
    "007_create_backorders.sql"
    "008_create_returns.sql"
    "009_create_shipments.sql"
    "010_create_purchase_orders.sql"
    "011_create_inventory_transactions.sql"
)

for file in "${MIGRATION_FILES[@]}"; do
    filepath="$SCRIPT_DIR/migrations/$file"
    if [ -f "$filepath" ]; then
        run_sql_file "$filepath" "$file"
    else
        echo -e "${RED}Warning: Migration file not found: $file${NC}"
    fi
done

echo ""

# Create views
echo -e "${BLUE}═══════════════════════════════════════════════${NC}"
echo -e "${BLUE}Creating Views${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════${NC}"
echo ""

VIEW_FILES=(
    "001_dashboard_metrics.sql"
    "002_inventory_availability.sql"
)

for file in "${VIEW_FILES[@]}"; do
    filepath="$SCRIPT_DIR/views/$file"
    if [ -f "$filepath" ]; then
        run_sql_file "$filepath" "$file"
    else
        echo -e "${YELLOW}Warning: View file not found: $file${NC}"
    fi
done

echo ""

# Load seed data if requested
if [ "$SEED_DATA" = true ]; then
    echo -e "${BLUE}═══════════════════════════════════════════════${NC}"
    echo -e "${BLUE}Loading Seed Data${NC}"
    echo -e "${BLUE}═══════════════════════════════════════════════${NC}"
    echo ""

    SEED_FILES=(
        "001_seed_warehouses.sql"
        "002_seed_customers.sql"
        "003_seed_products.sql"
    )

    for file in "${SEED_FILES[@]}"; do
        filepath="$SCRIPT_DIR/seeds/$file"
        if [ -f "$filepath" ]; then
            run_sql_file "$filepath" "$file"
        else
            echo -e "${YELLOW}Warning: Seed file not found: $file${NC}"
        fi
    done

    echo ""
fi

# Verify installation
echo -e "${BLUE}═══════════════════════════════════════════════${NC}"
echo -e "${BLUE}Verifying Installation${NC}"
echo -e "${BLUE}═══════════════════════════════════════════════${NC}"
echo ""

# Count tables
TABLE_COUNT=$($PSQL_CMD -d $DB_NAME -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE';")
echo -e "Tables created:  ${GREEN}$TABLE_COUNT${NC}"

# Count views
VIEW_COUNT=$($PSQL_CMD -d $DB_NAME -t -c "SELECT COUNT(*) FROM information_schema.views WHERE table_schema = 'public';")
echo -e "Views created:   ${GREEN}$VIEW_COUNT${NC}"

# Count enums
ENUM_COUNT=$($PSQL_CMD -d $DB_NAME -t -c "SELECT COUNT(*) FROM pg_type WHERE typcategory = 'E';")
echo -e "Enums created:   ${GREEN}$ENUM_COUNT${NC}"

# Count functions
FUNC_COUNT=$($PSQL_CMD -d $DB_NAME -t -c "SELECT COUNT(*) FROM pg_proc WHERE pronamespace = (SELECT oid FROM pg_namespace WHERE nspname = 'public');")
echo -e "Functions:       ${GREEN}$FUNC_COUNT${NC}"

if [ "$SEED_DATA" = true ]; then
    echo ""
    echo -e "${YELLOW}Seed Data Summary:${NC}"

    # Count seeded records
    WAREHOUSE_COUNT=$($PSQL_CMD -d $DB_NAME -t -c "SELECT COUNT(*) FROM warehouses;")
    CUSTOMER_COUNT=$($PSQL_CMD -d $DB_NAME -t -c "SELECT COUNT(*) FROM customers;")
    PRODUCT_COUNT=$($PSQL_CMD -d $DB_NAME -t -c "SELECT COUNT(*) FROM products;")

    echo -e "Warehouses:      ${GREEN}$WAREHOUSE_COUNT${NC}"
    echo -e "Customers:       ${GREEN}$CUSTOMER_COUNT${NC}"
    echo -e "Products:        ${GREEN}$PRODUCT_COUNT${NC}"
fi

echo ""
echo -e "${GREEN}╔═══════════════════════════════════════════════╗${NC}"
echo -e "${GREEN}║         Installation Completed Successfully! ║${NC}"
echo -e "${GREEN}╚═══════════════════════════════════════════════╝${NC}"
echo ""
echo -e "${YELLOW}Next Steps:${NC}"
echo -e "1. Connect to your database: ${BLUE}psql -U $DB_USER -d $DB_NAME${NC}"
echo -e "2. View tables: ${BLUE}\\dt${NC}"
echo -e "3. View views: ${BLUE}\\dv${NC}"
echo -e "4. Check dashboard metrics: ${BLUE}SELECT * FROM v_dashboard_metrics;${NC}"
echo ""
echo -e "${YELLOW}Documentation:${NC}"
echo -e "See README.md for detailed usage instructions and examples"
echo ""
