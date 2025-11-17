from pydantic import BaseModel, ConfigDict
from typing import List, Optional
from datetime import datetime
from bson import ObjectId
from .user import PyObjectId


class MessageBase(BaseModel):
    content: str


class MessageCreate(MessageBase):
    attachments: List[str] = []
    reply_to: Optional[str] = None

class MessageUpdate(BaseModel):
    content: str

class ReactionAdd(BaseModel):
    emoji: str


class Reaction(BaseModel):
    emoji: str
    users: List[str] = []  # List of user IDs who reacted

class MessageInDB(MessageBase):
    id: Optional[PyObjectId] = None
    channel_id: PyObjectId
    author_id: PyObjectId
    attachments: List[str] = []
    created_at: datetime
    edited_at: Optional[datetime] = None
    reply_to: Optional[PyObjectId] = None
    reactions: List[Reaction] = []
    pinned: bool = False
    
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True
    )


class MessageResponse(MessageBase):
    id: str
    channel_id: str
    author_id: str
    author_username: Optional[str] = None
    author_avatar: Optional[str] = None
    attachments: List[str]
    created_at: datetime
    edited_at: Optional[datetime] = None
    reply_to: Optional[str] = None
    reactions: List[Reaction] = []
    pinned: bool = False
    
    model_config = ConfigDict(populate_by_name=True)


class MessagesListResponse(BaseModel):
    messages: List[MessageResponse]
    next_cursor: Optional[str] = None
    has_more: bool = False

