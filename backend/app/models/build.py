from pydantic import BaseModel, Field
from typing import Optional, List, Dict
from enum import Enum


class ChannelType(str, Enum):
    text = "text"
    voice = "voice"


class PermissionType(str, Enum):
    # Server-Wide Permissions
    ADMINISTRATOR = "ADMINISTRATOR"
    MANAGE_SERVER = "MANAGE_SERVER"
    MANAGE_ROLES = "MANAGE_ROLES"
    MANAGE_CHANNELS = "MANAGE_CHANNELS"
    MANAGE_MESSAGES = "MANAGE_MESSAGES"
    MANAGE_NICKNAMES = "MANAGE_NICKNAMES"
    KICK_MEMBERS = "KICK_MEMBERS"
    BAN_MEMBERS = "BAN_MEMBERS"
    VIEW_AUDIT_LOG = "VIEW_AUDIT_LOG"
    INVITE_OTHERS = "INVITE_OTHERS"
    
    # Voice/Stage Permissions
    CONNECT_VC = "CONNECT_VC"
    SPEAK = "SPEAK"
    MUTE_MEMBERS = "MUTE_MEMBERS"
    DEAFEN_MEMBERS = "DEAFEN_MEMBERS"
    MOVE_MEMBERS = "MOVE_MEMBERS"
    STREAM = "STREAM"
    
    # Text Permissions
    SEND_MESSAGES = "SEND_MESSAGES"
    MENTION_EVERYONE = "MENTION_EVERYONE"
    MENTION_ROLES = "MENTION_ROLES"
    EMBED_LINKS = "EMBED_LINKS"
    ATTACH_FILES = "ATTACH_FILES"
    USE_EXTERNAL_EMOJIS = "USE_EXTERNAL_EMOJIS"
    REACTIONS_ADD = "REACTIONS_ADD"
    
    # Visibility Permissions
    VIEW_CHANNEL = "VIEW_CHANNEL"
    READ_MESSAGE_HISTORY = "READ_MESSAGE_HISTORY"


class ServerSpec(BaseModel):
    """Specification for a server to be built"""
    name: str = Field(..., description="Name of the server")
    icon: Optional[str] = Field(None, description="URL or path to server icon")


class RoleSpec(BaseModel):
    """Specification for a role to be built"""
    name: str = Field(..., description="Name of the role")
    color: str = Field("#99AAB5", description="Hex color code for the role")
    permissions: List[PermissionType] = Field(default_factory=list, description="List of permissions for this role")


class ChannelSpec(BaseModel):
    """Specification for a channel to be built"""
    name: str = Field(..., description="Name of the channel")
    type: ChannelType = Field(ChannelType.text, description="Type of channel: text or voice")
    category: Optional[str] = Field(None, description="Name of the category this channel belongs to")
    permissions_overrides: Optional[Dict[str, List[str]]] = Field(
        None, 
        description="Permission overrides for roles. Format: {'RoleName': ['PERMISSION', 'PERMISSION:false']}"
    )


class CategorySpec(BaseModel):
    """Specification for a category with channels"""
    name: str = Field(..., description="Name of the category")
    channels: List[ChannelSpec] = Field(default_factory=list, description="List of channels in this category")
    private: bool = Field(False, description="Whether this category is private (restricted)")
    allowed_roles: List[str] = Field(default_factory=list, description="Roles that can access this private category")


class BuildRequest(BaseModel):
    """Request to build server structures from natural language"""
    prompt: str = Field(..., description="Natural language prompt describing what to build")
    server_id: Optional[str] = Field(None, description="Server ID if building in existing server")


class BuildResponse(BaseModel):
    """Response containing the parsed build structure"""
    server: Optional[ServerSpec] = None
    roles: List[RoleSpec] = Field(default_factory=list)
    categories: List[CategorySpec] = Field(default_factory=list)
    channel: Optional[ChannelSpec] = None
    build_type: str = Field(..., description="Type of build: 'full_server', 'category', 'single_channel', or 'roles'")


class BuildExecutionResponse(BaseModel):
    """Response after executing the build"""
    success: bool
    message: str
    created_server_id: Optional[str] = None
    created_role_ids: List[str] = Field(default_factory=list)
    created_category_ids: List[str] = Field(default_factory=list)
    created_channel_ids: List[str] = Field(default_factory=list)


