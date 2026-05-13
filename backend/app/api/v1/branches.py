import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database import get_db
from app.core.deps import get_current_user, require_admin
from app.models.branch import Branch
from app.models.user import User

router = APIRouter(prefix="/branches", tags=["branches"])


class BranchCreate(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    address: str | None = None


class BranchOut(BaseModel):
    id: uuid.UUID
    name: str
    address: str | None = None
    model_config = {"from_attributes": True}


@router.get("/", response_model=list[BranchOut])
def list_branches(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    return db.query(Branch).filter(Branch.tenant_id == user.tenant_id).order_by(Branch.name).all()


@router.post("/", response_model=BranchOut, status_code=201)
def create_branch(body: BranchCreate, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    name = body.name.strip()
    if db.query(Branch).filter(Branch.tenant_id == user.tenant_id, Branch.name == name).first():
        raise HTTPException(status_code=409, detail="Branch name already exists")
    branch = Branch(tenant_id=user.tenant_id, name=name, address=body.address)
    db.add(branch)
    db.commit()
    db.refresh(branch)
    return branch


@router.put("/{branch_id}", response_model=BranchOut)
def update_branch(branch_id: uuid.UUID, body: BranchCreate, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    branch = db.query(Branch).filter(Branch.id == branch_id, Branch.tenant_id == user.tenant_id).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found")
    name = body.name.strip()
    conflict = db.query(Branch).filter(Branch.tenant_id == user.tenant_id, Branch.name == name, Branch.id != branch_id).first()
    if conflict:
        raise HTTPException(status_code=409, detail="Branch name already exists")
    branch.name = name
    branch.address = body.address
    db.commit()
    db.refresh(branch)
    return branch


@router.delete("/{branch_id}", status_code=204)
def delete_branch(branch_id: uuid.UUID, db: Session = Depends(get_db), user: User = Depends(require_admin)):
    branch = db.query(Branch).filter(Branch.id == branch_id, Branch.tenant_id == user.tenant_id).first()
    if not branch:
        raise HTTPException(status_code=404, detail="Branch not found")
    # Unassign users from this branch before deleting (SET NULL via FK ondelete handles this in DB)
    db.delete(branch)
    db.commit()
