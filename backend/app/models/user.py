from pydantic import BaseModel, EmailStr, ConfigDict, GetCoreSchemaHandler, field_validator
from pydantic_core import core_schema
from typing import Optional, Any
from datetime import datetime
from bson import ObjectId


class PyObjectId(ObjectId):
    @classmethod
    def __get_pydantic_core_schema__(
        cls, source_type: Any, handler: GetCoreSchemaHandler
    ) -> core_schema.CoreSchema:
        return core_schema.union_schema([
            core_schema.is_instance_schema(ObjectId),
            core_schema.chain_schema([
                core_schema.str_schema(),
                core_schema.no_info_plain_validator_function(cls.validate),
            ])
        ],
        serialization=core_schema.plain_serializer_function_ser_schema(
            lambda x: str(x)
        ))
    
    @classmethod
    def validate(cls, v):
        if isinstance(v, ObjectId):
            return v
        if ObjectId.is_valid(v):
            return ObjectId(v)
        raise ValueError("Invalid ObjectId")


class UserBase(BaseModel):
    username: str
    email: EmailStr


class UserCreate(UserBase):
    password: str
    
    @field_validator('password')
    @classmethod
    def password_min_length(cls, v: str) -> str:
        if len(v) < 6:
            raise ValueError('Password must be at least 6 characters long')
        return v


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class UserInDB(UserBase):
    id: Optional[PyObjectId] = None
    password_hash: str
    created_at: datetime
    avatar_url: Optional[str] = None
    banner_url: Optional[str] = None
    bio: Optional[str] = None
    pronouns: Optional[str] = None
    tags: list[str] = []
    theme_colors: list[str] = ["#5865F2", "#EB459E"]  # 2-color theme for profile card
    status: str = "offline"  # online, offline, idle, dnd
    last_seen: Optional[datetime] = None
    spotify_access_token: Optional[str] = None
    spotify_refresh_token: Optional[str] = None
    spotify_token_expires_at: Optional[datetime] = None
    youtube_access_token: Optional[str] = None
    youtube_refresh_token: Optional[str] = None
    youtube_token_expires_at: Optional[datetime] = None
    
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True
    )


class UserResponse(UserBase):
    id: str
    created_at: datetime
    avatar_url: Optional[str] = None
    banner_url: Optional[str] = None
    bio: Optional[str] = None
    pronouns: Optional[str] = None
    tags: list[str] = []
    theme_colors: list[str] = ["#5865F2", "#EB459E"]  # 2-color theme for profile card
    status: str = "offline"
    last_seen: Optional[datetime] = None
    
    model_config = ConfigDict(populate_by_name=True)
