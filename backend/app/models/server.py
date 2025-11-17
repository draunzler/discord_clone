from pydantic import BaseModel, ConfigDict
from typing import List, Optional, Dict
from datetime import datetime
from bson import ObjectId
from .user import PyObjectId


class CustomEmoji(BaseModel):
    id: str
    name: str
    url: str
    created_at: datetime
    created_by: str


class ServerBase(BaseModel):
    name: str
    icon_url: Optional[str] = None


class ServerCreate(ServerBase):
    pass


class ServerUpdate(BaseModel):
    name: Optional[str] = None
    icon_url: Optional[str] = None


class ServerInDB(ServerBase):
    id: Optional[PyObjectId] = None
    owner_id: PyObjectId
    members: List[PyObjectId] = []
    member_roles: Dict[str, List[str]] = {}  # {user_id: [role_id1, role_id2]}
    custom_emojis: List[CustomEmoji] = []
    created_at: datetime
    
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True
    )


class ServerResponse(ServerBase):
    id: str
    owner_id: str
    members: List[str]
    member_roles: Dict[str, List[str]] = {}
    custom_emojis: List[CustomEmoji] = []
    created_at: datetime
    
    model_config = ConfigDict(populate_by_name=True)

