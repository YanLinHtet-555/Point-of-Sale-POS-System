"""initial tables

Revision ID: 0001
Revises:
Create Date: 2026-05-02

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects.postgresql import UUID

revision: str = "0001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ----------------------------------------------------------
    # Extensions
    # ----------------------------------------------------------
    op.execute('CREATE EXTENSION IF NOT EXISTS "pgcrypto"')

    # ----------------------------------------------------------
    # Tables
    # ----------------------------------------------------------
    op.create_table(
        "tenants",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
    )

    op.create_table(
        "users",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", UUID(as_uuid=True), sa.ForeignKey("tenants.id", ondelete="CASCADE")),
        sa.Column("name", sa.Text),
        sa.Column("email", sa.Text, unique=True),
        sa.Column("password_hash", sa.Text),
        sa.Column("role", sa.Text, server_default="staff"),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
        sa.CheckConstraint("role IN ('admin', 'staff')", name="ck_users_role"),
    )

    op.create_table(
        "products",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", UUID(as_uuid=True), sa.ForeignKey("tenants.id", ondelete="CASCADE")),
        sa.Column("barcode", sa.Text),
        sa.Column("name", sa.Text, nullable=False),
        sa.Column("price", sa.Numeric(10, 2), nullable=False, server_default="0.00"),
        sa.Column("stock_qty", sa.Integer, server_default="0"),
        sa.Column("reorder_level", sa.Integer, server_default="5"),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
        sa.UniqueConstraint("tenant_id", "barcode", name="uq_products_tenant_barcode"),
    )

    op.create_table(
        "customers",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", UUID(as_uuid=True), sa.ForeignKey("tenants.id", ondelete="CASCADE")),
        sa.Column("name", sa.Text),
        sa.Column("phone", sa.Text),
        sa.Column("source", sa.Text),
        sa.Column("loyalty_points", sa.Integer, server_default="0"),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
    )

    op.create_table(
        "orders",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("tenant_id", UUID(as_uuid=True), sa.ForeignKey("tenants.id", ondelete="CASCADE")),
        sa.Column("customer_id", UUID(as_uuid=True), sa.ForeignKey("customers.id"), nullable=True),
        sa.Column("total_amount", sa.Numeric(10, 2), server_default="0.00"),
        sa.Column("status", sa.Text, server_default="pending"),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('pending', 'completed', 'cancelled')", name="ck_orders_status"),
    )

    op.create_table(
        "order_items",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("order_id", UUID(as_uuid=True), sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False),
        sa.Column("product_id", UUID(as_uuid=True), sa.ForeignKey("products.id"), nullable=False),
        sa.Column("qty", sa.Integer, nullable=False, server_default="1"),
        sa.Column("price", sa.Numeric(10, 2), nullable=False),
    )

    op.create_table(
        "payments",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("order_id", UUID(as_uuid=True), sa.ForeignKey("orders.id", ondelete="CASCADE")),
        sa.Column("amount", sa.Numeric(10, 2)),
        sa.Column("method", sa.Text),
        sa.Column("paid_at", sa.DateTime, server_default=sa.func.now()),
    )

    op.create_table(
        "inventory_logs",
        sa.Column("id", UUID(as_uuid=True), primary_key=True, server_default=sa.text("gen_random_uuid()")),
        sa.Column("product_id", UUID(as_uuid=True), sa.ForeignKey("products.id", ondelete="CASCADE")),
        sa.Column("order_id", UUID(as_uuid=True), sa.ForeignKey("orders.id"), nullable=True),
        sa.Column("user_id", UUID(as_uuid=True), sa.ForeignKey("users.id"), nullable=True),
        sa.Column("change_qty", sa.Integer),
        sa.Column("type", sa.Text),
        sa.Column("note", sa.Text, nullable=True),
        sa.Column("created_at", sa.DateTime, server_default=sa.func.now()),
        sa.CheckConstraint("type IN ('sale', 'restock', 'adjustment')", name="ck_inventory_logs_type"),
    )

    # ----------------------------------------------------------
    # Indexes
    # ----------------------------------------------------------
    # products: tenant+barcode covers tenant-only queries too (left prefix)
    op.create_index("idx_products_barcode_search", "products", ["tenant_id", "barcode"])
    op.create_index("idx_orders_tenant", "orders", ["tenant_id"])
    op.create_index("idx_orders_customer", "orders", ["customer_id"])
    op.create_index("idx_order_items_lookup", "order_items", ["order_id"])
    op.create_index("idx_customers_phone", "customers", ["tenant_id", "phone"])
    op.create_index("idx_inventory_logs_product", "inventory_logs", ["product_id"])

    # ----------------------------------------------------------
    # Triggers
    # ----------------------------------------------------------

    # INSERT on order_items → subtract stock, log sale
    op.execute("""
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
    """)

    op.execute("""
        CREATE TRIGGER trg_after_item_scan
        AFTER INSERT ON order_items
        FOR EACH ROW EXECUTE FUNCTION fn_update_stock_on_scan();
    """)

    # DELETE on order_items → restore stock, log adjustment
    op.execute("""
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
    """)

    op.execute("""
        CREATE TRIGGER trg_after_item_delete
        AFTER DELETE ON order_items
        FOR EACH ROW EXECUTE FUNCTION fn_restore_stock_on_delete();
    """)


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_after_item_delete ON order_items")
    op.execute("DROP TRIGGER IF EXISTS trg_after_item_scan ON order_items")
    op.execute("DROP FUNCTION IF EXISTS fn_restore_stock_on_delete")
    op.execute("DROP FUNCTION IF EXISTS fn_update_stock_on_scan")

    op.drop_index("idx_inventory_logs_product")
    op.drop_index("idx_customers_phone")
    op.drop_index("idx_order_items_lookup")
    op.drop_index("idx_orders_customer")
    op.drop_index("idx_orders_tenant")
    op.drop_index("idx_products_barcode_search")

    op.drop_table("inventory_logs")
    op.drop_table("payments")
    op.drop_table("order_items")
    op.drop_table("orders")
    op.drop_table("customers")
    op.drop_table("products")
    op.drop_table("users")
    op.drop_table("tenants")
