from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class GeneratedImageCreate(BaseModel):
    prompt: str
    image_url: str
    channel_id: Optional[str] = None
    dm_channel_id: Optional[str] = None


class GeneratedImageInDB(BaseModel):
    id: str
    prompt: str
    image_url: str
    user_id: str
    channel_id: Optional[str] = None
    dm_channel_id: Optional[str] = None
    created_at: datetime
    model: str = "stable-diffusion-xl-base-1.0"


class GeneratedImageResponse(BaseModel):
    id: str
    prompt: str
    image_url: str
    user_id: str
    channel_id: Optional[str] = None
    dm_channel_id: Optional[str] = None
    created_at: datetime
    model: str


