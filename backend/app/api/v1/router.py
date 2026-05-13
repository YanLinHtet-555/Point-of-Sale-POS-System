from fastapi import APIRouter
from sqlalchemy import text
from app.api.v1 import products, sales, dashboard, inventory, returns, defects, auth, users, catalog, branches
from app.database import engine

router = APIRouter()


@router.get("/health")
def health_check():
    db_status = "ok"
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
    except Exception as exc:
        db_status = str(exc)[:120]
    return {
        "status": "ok" if db_status == "ok" else "degraded",
        "db": db_status,
    }


router.include_router(auth.router)
router.include_router(users.router)
router.include_router(products.router)
router.include_router(sales.router)
router.include_router(dashboard.router)
router.include_router(inventory.router)
router.include_router(returns.router)
router.include_router(defects.router)
router.include_router(catalog.categories_router)
router.include_router(catalog.units_router)
router.include_router(catalog.product_names_router)
router.include_router(branches.router)
