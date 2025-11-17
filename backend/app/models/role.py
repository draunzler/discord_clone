from pydantic import BaseModel, ConfigDict
from typing import Optional, List
from datetime import datetime
from .user import PyObjectId


class RolePermissions(BaseModel):
    """Permission flags for a role"""
    # Server-Wide Permissions
    administrator: bool = False  # Bypass all permissions (super user)
    manage_server: bool = False  # Edit server settings, name, icon, etc.
    manage_roles: bool = False  # Create, edit, delete roles
    manage_channels: bool = False  # Create, edit, delete channels
    manage_messages: bool = False  # Delete or pin others' messages
    manage_nicknames: bool = False  # Change other users' nicknames
    kick_members: bool = False  # Kick users from server
    ban_members: bool = False  # Ban/unban users
    view_audit_log: bool = False  # See server logs for moderation actions
    invite_others: bool = False  # Create invite links
    
    # Voice/Stage Permissions
    connect_vc: bool = True  # Join voice channels
    speak: bool = True  # Talk in voice channels
    mute_members: bool = False  # Mute others in voice
    deafen_members: bool = False  # Server-deafen others
    move_members: bool = False  # Move users between VCs
    stream: bool = True  # Share screen/stream in VC
    
    # Text Permissions
    send_messages: bool = True  # Send messages in text channels
    mention_everyone: bool = False  # Tag @everyone / @here
    mention_roles: bool = True  # Tag specific roles
    embed_links: bool = True  # Send embeds (rich previews)
    attach_files: bool = True  # Send files/images
    use_external_emojis: bool = True  # Use emojis from other servers
    reactions_add: bool = True  # Add reactions to messages
    
    # Visibility Permissions
    view_channel: bool = True  # Read messages/see channel exists
    read_message_history: bool = True  # Scroll back in chat history
    
    # Bonus Permissions
    manage_events: bool = False  # Create/edit/delete events
    priority_speaker: bool = False  # Priority volume in VC
    moderate_members: bool = False  # Timeout users for X minutes
    use_application_commands: bool = True  # Slash commands
    use_voice_activation: bool = True  # Speak without push-to-talk


class RoleBase(BaseModel):
    name: str
    color: Optional[str] = "#99AAB5"  # Default Discord grey
    permissions: RolePermissions = RolePermissions()
    position: int = 0  # Higher position = higher in hierarchy
    mentionable: bool = True


class RoleCreate(RoleBase):
    pass


class RoleUpdate(BaseModel):
    name: Optional[str] = None
    color: Optional[str] = None
    permissions: Optional[RolePermissions] = None
    position: Optional[int] = None
    mentionable: Optional[bool] = None


class RoleInDB(RoleBase):
    id: Optional[PyObjectId] = None
    server_id: PyObjectId
    created_at: datetime
    
    model_config = ConfigDict(
        populate_by_name=True,
        arbitrary_types_allowed=True
    )


class RoleResponse(RoleBase):
    id: str
    server_id: str
    created_at: datetime
    
    model_config = ConfigDict(populate_by_name=True)


class MemberRole(BaseModel):
    """Represents a user's role in a server"""
    user_id: str
    role_ids: List[str] = []

