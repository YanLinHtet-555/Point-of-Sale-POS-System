import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.deps import get_current_user, require_admin
from app.models.catalog import Category, Unit, ProductName
from app.models.user import User

categories_router    = APIRouter(prefix="/categories",    tags=["catalog"])
units_router         = APIRouter(prefix="/units",         tags=["catalog"])
product_names_router = APIRouter(prefix="/product-names", tags=["catalog"])


class CatalogItemCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class CatalogItemOut(BaseModel):
    id: uuid.UUID
    name: str
    model_config = {"from_attributes": True}


# ── Categories ───────────────────────────────────���────────────

@categories_router.get("/", response_model=list[CatalogItemOut])
def list_categories(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.query(Category).filter(Category.tenant_id == user.tenant_id).order_by(Category.name).all()


@categories_router.post("/", response_model=CatalogItemOut, status_code=201)
def create_category(body: CatalogItemCreate, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    name = body.name.strip()
    if db.query(Category).filter(Category.tenant_id == user.tenant_id, Category.name == name).first():
        raise HTTPException(status_code=409, detail="Category already exists")
    cat = Category(tenant_id=user.tenant_id, name=name)
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


@categories_router.delete("/{cat_id}", status_code=204)
def delete_category(cat_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    cat = db.query(Category).filter(Category.id == cat_id, Category.tenant_id == user.tenant_id).first()
    if not cat:
        raise HTTPException(status_code=404, detail="Category not found")
    db.delete(cat)
    db.commit()


# ── Units ─────────────────────────────────────────────────────

@units_router.get("/", response_model=list[CatalogItemOut])
def list_units(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.query(Unit).filter(Unit.tenant_id == user.tenant_id).order_by(Unit.name).all()


@units_router.post("/", response_model=CatalogItemOut, status_code=201)
def create_unit(body: CatalogItemCreate, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    name = body.name.strip()
    if db.query(Unit).filter(Unit.tenant_id == user.tenant_id, Unit.name == name).first():
        raise HTTPException(status_code=409, detail="Unit already exists")
    unit = Unit(tenant_id=user.tenant_id, name=name)
    db.add(unit)
    db.commit()
    db.refresh(unit)
    return unit


@units_router.delete("/{unit_id}", status_code=204)
def delete_unit(unit_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    unit = db.query(Unit).filter(Unit.id == unit_id, Unit.tenant_id == user.tenant_id).first()
    if not unit:
        raise HTTPException(status_code=404, detail="Unit not found")
    db.delete(unit)
    db.commit()


# ── Product Names ─────────────────────────────────────────────

@product_names_router.get("/", response_model=list[CatalogItemOut])
def list_product_names(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.query(ProductName).filter(ProductName.tenant_id == user.tenant_id).order_by(ProductName.name).all()


@product_names_router.post("/", response_model=CatalogItemOut, status_code=201)
def create_product_name(body: CatalogItemCreate, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    name = body.name.strip()
    if db.query(ProductName).filter(ProductName.tenant_id == user.tenant_id, ProductName.name == name).first():
        raise HTTPException(status_code=409, detail="Product name already exists")
    pn = ProductName(tenant_id=user.tenant_id, name=name)
    db.add(pn)
    db.commit()
    db.refresh(pn)
    return pn


@product_names_router.delete("/{pn_id}", status_code=204)
def delete_product_name(pn_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    pn = db.query(ProductName).filter(ProductName.id == pn_id, ProductName.tenant_id == user.tenant_id).first()
    if not pn:
        raise HTTPException(status_code=404, detail="Product name not found")
    db.delete(pn)
    db.commit()
