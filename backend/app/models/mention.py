from pydantic import BaseModel
from typing import Optional
from datetime import datetime


class MentionResponse(BaseModel):
    id: str
    message_id: str
    channel_id: str
    server_id: Optional[str] = None
    dm_channel_id: Optional[str] = None
    mentioned_user_id: str
    mentioner_id: str
    mentioner_username: str
    content: str
    is_read: bool
    created_at: datetime


class ServerMentionSummary(BaseModel):
    server_id: str
    server_name: str
    unread_mention_count: int
    last_mention_at: datetime


class ChannelMentionSummary(BaseModel):
    channel_id: str
    channel_name: str
    unread_mention_count: int
    last_mention_at: datetime

