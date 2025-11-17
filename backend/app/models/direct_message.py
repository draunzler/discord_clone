from pydantic import BaseModel, ConfigDict
from typing import List, Optional
from datetime import datetime
from .user import PyObjectId


class DirectMessageChannelBase(BaseModel):
    """Represents a DM channel between users"""
    participants: List[str]  # List of user IDs


class DirectMessageChannelInDB(DirectMessageChannelBase):
    id: Optional[PyObjectId] = None
    created_at: datetime
    last_message_at: Optional[datetime] = None
    
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True
    )


class DirectMessageChannelResponse(DirectMessageChannelBase):
    id: str
    created_at: datetime
    last_message_at: Optional[datetime] = None
    
    model_config = ConfigDict(populate_by_name=True)


class DirectMessageBase(BaseModel):
    content: str


class DirectMessageCreate(DirectMessageBase):
    attachments: List[str] = []


class DirectMessageInDB(DirectMessageBase):
    id: Optional[PyObjectId] = None
    dm_channel_id: PyObjectId
    author_id: PyObjectId
    attachments: List[str] = []
    created_at: datetime
    edited_at: Optional[datetime] = None
    
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True
    )


class DirectMessageResponse(DirectMessageBase):
    id: str
    dm_channel_id: str
    author_id: str
    author_username: Optional[str] = None
    author_avatar: Optional[str] = None
    attachments: List[str]
    created_at: datetime
    edited_at: Optional[datetime] = None
    
    model_config = ConfigDict(populate_by_name=True)

