import json

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.models.branch import Branch
from app.schemas.auth import LoginRequest, TokenOut
from app.core.security import verify_password, create_access_token

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenOut)
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == body.email).first()
    if not user or not verify_password(body.password, user.password_hash or ""):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )
    token = create_access_token({
        "sub": str(user.id),
        "role": user.role,
        "tenant_id": str(user.tenant_id),
    })
    permissions = None
    if user.permissions:
        try:
            permissions = json.loads(user.permissions)
        except Exception:
            pass
    branch_name = None
    if user.branch_id:
        branch = db.query(Branch).filter(Branch.id == user.branch_id).first()
        branch_name = branch.name if branch else None
    return TokenOut(
        access_token=token,
        role=user.role,
        name=user.name,
        permissions=permissions,
        branch_id=user.branch_id,
        branch_name=branch_name,
    )
