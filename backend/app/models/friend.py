from pydantic import BaseModel
from typing import Optional
from datetime import datetime
from enum import Enum


class FriendRequestStatus(str, Enum):
    PENDING = "pending"
    ACCEPTED = "accepted"
    DECLINED = "declined"


class FriendRequestCreate(BaseModel):
    recipient_username: str


class FriendRequestResponse(BaseModel):
    id: str
    sender_id: str
    sender_username: str
    sender_avatar_url: Optional[str] = None
    recipient_id: str
    recipient_username: str
    recipient_avatar_url: Optional[str] = None
    status: FriendRequestStatus
    created_at: datetime


class FriendResponse(BaseModel):
    id: str
    username: str
    email: str
    avatar_url: Optional[str] = None
    status: str = "offline"
    last_seen: Optional[datetime] = None

