-- ==========================================================
-- 1. EXTENSIONS (Ensure UUID support)
-- ==========================================================
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==========================================================
-- 2. TABLES SETUP
-- ==========================================================

-- TENANTS (Different shops/clients)
CREATE TABLE tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- USERS (Staff/Admins)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    name TEXT,
    email TEXT UNIQUE,
    password_hash TEXT,
    role TEXT DEFAULT 'staff' CHECK (role IN ('admin', 'staff')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- PRODUCTS (With Barcode Scanning support)
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    barcode TEXT,
    name TEXT NOT NULL,
    price NUMERIC(10,2) NOT NULL DEFAULT 0.00,
    stock_qty INT DEFAULT 0,
    reorder_level INT DEFAULT 5,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(tenant_id, barcode)
);

-- CUSTOMERS (CRM)
CREATE TABLE customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    name TEXT,
    phone TEXT,
    source TEXT, -- walk-in / facebook
    loyalty_points INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ORDERS
CREATE TABLE orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    customer_id UUID REFERENCES customers(id),
    total_amount NUMERIC(10,2) DEFAULT 0.00,
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'completed', 'cancelled')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ORDER ITEMS (The Scan List)
CREATE TABLE order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE NOT NULL,
    product_id UUID REFERENCES products(id) NOT NULL,
    qty INT NOT NULL DEFAULT 1,
    price NUMERIC(10,2) NOT NULL -- Captured at time of scan
);

-- PAYMENTS
CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    amount NUMERIC(10,2),
    method TEXT,
    paid_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- INVENTORY LOGS (Audit trail for every stock movement)
CREATE TABLE inventory_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID REFERENCES products(id) ON DELETE CASCADE,
    order_id UUID REFERENCES orders(id),       -- set on sale
    user_id UUID REFERENCES users(id),         -- set on manual restock
    change_qty INT,                             -- negative = sold, positive = restocked
    type TEXT CHECK (type IN ('sale', 'restock', 'adjustment')),
    note TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================================
-- 3. AUTOMATION (Triggers for Inventory)
-- ==========================================================

-- INSERT on order_items → subtract stock and log the sale
CREATE OR REPLACE FUNCTION fn_update_stock_on_scan()
RETURNS TRIGGER AS $$
DECLARE
    current_stock INT;
BEGIN
    SELECT stock_qty INTO current_stock
    FROM products
    WHERE id = NEW.product_id
    FOR UPDATE;

    IF current_stock < NEW.qty THEN
        RAISE EXCEPTION 'Insufficient stock for product %', NEW.product_id;
    END IF;

    UPDATE products
    SET stock_qty = stock_qty - NEW.qty
    WHERE id = NEW.product_id;

    INSERT INTO inventory_logs (product_id, order_id, change_qty, type)
    VALUES (NEW.product_id, NEW.order_id, -NEW.qty, 'sale');

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_after_item_scan
AFTER INSERT ON order_items
FOR EACH ROW EXECUTE FUNCTION fn_update_stock_on_scan();

-- DELETE on order_items → restore stock and log adjustment
CREATE OR REPLACE FUNCTION fn_restore_stock_on_delete()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE products
    SET stock_qty = stock_qty + OLD.qty
    WHERE id = OLD.product_id;

    INSERT INTO inventory_logs (product_id, order_id, change_qty, type, note)
    VALUES (OLD.product_id, OLD.order_id, OLD.qty, 'adjustment', 'order item removed');

    RETURN OLD;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_after_item_delete
AFTER DELETE ON order_items
FOR EACH ROW EXECUTE FUNCTION fn_restore_stock_on_delete();

-- ==========================================================
-- 4. INDEXES (For Speed)
-- ==========================================================
CREATE INDEX idx_products_barcode_search ON products(tenant_id, barcode);
CREATE INDEX idx_orders_tenant ON orders(tenant_id);
CREATE INDEX idx_orders_customer ON orders(customer_id);
CREATE INDEX idx_products_tenant ON products(tenant_id);
CREATE INDEX idx_order_items_lookup ON order_items(order_id);
CREATE INDEX idx_customers_phone ON customers(tenant_id, phone);
CREATE INDEX idx_inventory_logs_product ON inventory_logs(product_id);
