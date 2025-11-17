from pydantic import BaseModel, ConfigDict
from typing import Optional
from datetime import datetime
from .user import PyObjectId
import secrets


class InviteBase(BaseModel):
    max_uses: Optional[int] = None  # None = unlimited
    expires_at: Optional[datetime] = None  # None = never expires


class InviteCreate(InviteBase):
    pass


class InviteInDB(InviteBase):
    id: Optional[PyObjectId] = None
    code: str  # Unique invite code
    server_id: PyObjectId
    inviter_id: PyObjectId
    uses: int = 0
    created_at: datetime
    
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True
    )


class InviteResponse(InviteBase):
    id: str
    code: str
    server_id: str
    inviter_id: str
    uses: int
    created_at: datetime
    
    model_config = ConfigDict(populate_by_name=True)


def generate_invite_code(length: int = 8) -> str:
    """Generate a random invite code"""
    return secrets.token_urlsafe(length)[:length]

