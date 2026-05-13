import uuid
from pydantic import BaseModel


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str
    name: str | None = None
    permissions: list[str] | None = None
    branch_id: uuid.UUID | None = None
    branch_name: str | None = None
