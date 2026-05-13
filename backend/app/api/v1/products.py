import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.deps import get_current_user, require_admin
from app.models.product import Product
from app.models.user import User
from app.schemas.product import ProductCreate, ProductUpdate, ProductOut, ProductOutAdmin

router = APIRouter(prefix="/products", tags=["products"])


def _serialize(product: Product, is_admin: bool):
    if is_admin:
        return ProductOutAdmin.model_validate(product)
    return ProductOut.model_validate(product)


@router.get("/")
def list_products(
    all: bool = False,
    branch_id: uuid.UUID | None = None,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    is_admin = user.role == "admin"
    query = db.query(Product).filter(Product.tenant_id == user.tenant_id)
    # Non-admin always sees only visible products; admin can pass ?all=true to include hidden
    if not (is_admin and all):
        query = query.filter(Product.is_hidden == False)  # noqa: E712
    # Branch filtering: staff auto-filtered to their branch; admin can optionally filter
    if not is_admin and user.branch_id is not None:
        query = query.filter(Product.branch_id == user.branch_id)
    elif is_admin and branch_id is not None:
        query = query.filter(Product.branch_id == branch_id)
    products = query.all()
    return [_serialize(p, is_admin) for p in products]


@router.patch("/{product_id}/visibility", status_code=200)
def toggle_visibility(product_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    product = db.query(Product).filter(Product.id == product_id, Product.tenant_id == user.tenant_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    product.is_hidden = not product.is_hidden
    db.commit()
    db.refresh(product)
    return _serialize(product, True)


@router.post("/", status_code=201)
def create_product(body: ProductCreate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    data = body.model_dump()
    if user.role != "admin":
        data["price"] = 0
        data["cost_price"] = None
        data["branch_id"] = user.branch_id  # staff auto-assigned to their branch
    product = Product(**data, tenant_id=user.tenant_id)
    db.add(product)
    db.commit()
    db.refresh(product)
    return _serialize(product, user.role == "admin")


@router.put("/{product_id}")
def update_product(product_id: uuid.UUID, body: ProductUpdate, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    product = db.query(Product).filter(Product.id == product_id, Product.tenant_id == user.tenant_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    updates = body.model_dump(exclude_none=True)
    if user.role != "admin":
        updates.pop("price", None)
        updates.pop("cost_price", None)
        updates.pop("branch_id", None)
    for field, value in updates.items():
        setattr(product, field, value)
    db.commit()
    db.refresh(product)
    return _serialize(product, user.role == "admin")


@router.delete("/{product_id}", status_code=204)
def delete_product(product_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    product = db.query(Product).filter(Product.id == product_id, Product.tenant_id == user.tenant_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    try:
        db.delete(product)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="Cannot delete — this product has sales history. Zero its stock instead.",
        )
