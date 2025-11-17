from pydantic import BaseModel, ConfigDict
from typing import Optional, Literal
from datetime import datetime
from bson import ObjectId
from .user import PyObjectId


class ChannelBase(BaseModel):
    name: str
    type: Literal["text", "voice"] = "text"
    category: Optional[str] = None  # Category name this channel belongs to


class ChannelCreate(ChannelBase):
    pass


class ChannelUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None


class ChannelInDB(ChannelBase):
    id: Optional[PyObjectId] = None
    server_id: PyObjectId
    created_at: datetime
    
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True
    )


class ChannelResponse(ChannelBase):
    id: str
    server_id: str
    created_at: datetime
    
    model_config = ConfigDict(populate_by_name=True)

