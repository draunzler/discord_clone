from fastapi import APIRouter, Depends, HTTPException
from typing import List
from datetime import datetime
import re
from app.models.direct_message import (
    DirectMessageCreate,
    DirectMessageResponse,
    DirectMessageChannelResponse
)
from app.models.user import UserInDB, UserResponse
from app.core.exceptions import InvalidObjectIdException
from app.utils.auth import get_current_user
from app.db.mongo import get_database
from bson import ObjectId
from app.api.routes.ws import manager

router = APIRouter(prefix="/api/dm", tags=["direct-messages"])


@router.get("/channels", response_model=List[DirectMessageChannelResponse])
async def get_dm_channels(current_user: UserInDB = Depends(get_current_user)):
    """Get all DM channels for the current user"""
    db = get_database()
    
    user_id_str = str(current_user.id)
    
    # Find all DM channels where user is a participant
    dm_channels_cursor = db.dm_channels.find({
        "participants": user_id_str
    }).sort("last_message_at", -1)
    
    channels = []
    async for channel in dm_channels_cursor:
        channel["id"] = str(channel["_id"])
        channels.append(DirectMessageChannelResponse(**channel))
    
    return channels


@router.post("/channels/{user_id}", response_model=DirectMessageChannelResponse)
async def create_or_get_dm_channel(
    user_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Create a DM channel with another user or get existing one"""
    db = get_database()
    
    # Can't DM yourself
    if user_id == str(current_user.id):
        raise HTTPException(status_code=400, detail="Cannot create DM with yourself")
    
    # Check if target user exists
    try:
        target_user_id = ObjectId(user_id)
    except:
        raise InvalidObjectIdException("user")
    
    target_user = await db.users.find_one({"_id": target_user_id})
    if not target_user:
        raise HTTPException(status_code=404, detail="User not found")
    
    current_user_id_str = str(current_user.id)
    
    # Check if DM channel already exists
    existing_channel = await db.dm_channels.find_one({
        "participants": {"$all": [current_user_id_str, user_id]}
    })
    
    if existing_channel:
        existing_channel["id"] = str(existing_channel["_id"])
        return DirectMessageChannelResponse(**existing_channel)
    
    # Create new DM channel
    channel_dict = {
        "participants": sorted([current_user_id_str, user_id]),
        "created_at": datetime.utcnow(),
        "last_message_at": None
    }
    
    result = await db.dm_channels.insert_one(channel_dict)
    channel_dict["id"] = str(result.inserted_id)
    
    return DirectMessageChannelResponse(**channel_dict)


@router.get("/channels/{dm_channel_id}/messages", response_model=List[DirectMessageResponse])
async def get_dm_messages(
    dm_channel_id: str,
    limit: int = 50,
    before: str = None,
    current_user: UserInDB = Depends(get_current_user)
):
    """Get messages from a DM channel"""
    db = get_database()
    
    try:
        dm_channel_object_id = ObjectId(dm_channel_id)
    except:
        raise InvalidObjectIdException("dm_channel")
    
    # Check if user has access to this DM channel
    dm_channel = await db.dm_channels.find_one({"_id": dm_channel_object_id})
    if not dm_channel:
        raise HTTPException(status_code=404, detail="DM channel not found")
    
    user_id_str = str(current_user.id)
    if user_id_str not in dm_channel["participants"]:
        raise HTTPException(status_code=403, detail="Access denied to DM channel")
    
    # Build query
    query = {"dm_channel_id": dm_channel_object_id}
    
    if before:
        try:
            before_object_id = ObjectId(before)
            query["_id"] = {"$lt": before_object_id}
        except:
            pass
    
    # Get messages
    messages_cursor = db.direct_messages.find(query).sort("_id", -1).limit(limit)
    
    messages_list = []
    async for message in messages_cursor:
        messages_list.append(message)
    
    # Get unique author IDs
    author_ids = list(set([ObjectId(msg["author_id"]) for msg in messages_list if msg.get("author_id")]))
    
    # Fetch all authors in one query
    authors_cursor = db.users.find({"_id": {"$in": author_ids}})
    authors_dict = {}
    async for author in authors_cursor:
        authors_dict[str(author["_id"])] = {
            "username": author.get("username", "Unknown User"),
            "avatar_url": author.get("avatar_url")
        }
    
    messages = []
    for message in messages_list:
        message["id"] = str(message["_id"])
        message["dm_channel_id"] = str(message["dm_channel_id"])
        author_id_str = str(message["author_id"])
        message["author_id"] = author_id_str
        
        # Add author information
        author_info = authors_dict.get(author_id_str, {"username": "Unknown User", "avatar_url": None})
        message["author_username"] = author_info["username"]
        message["author_avatar"] = author_info["avatar_url"]
        
        messages.append(DirectMessageResponse(**message))
    
    # Reverse to get chronological order
    messages.reverse()
    
    return messages


@router.post("/channels/{dm_channel_id}/messages", response_model=DirectMessageResponse)
async def send_dm_message(
    dm_channel_id: str,
    message_data: DirectMessageCreate,
    current_user: UserInDB = Depends(get_current_user)
):
    """Send a message in a DM channel"""
    db = get_database()
    
    try:
        dm_channel_object_id = ObjectId(dm_channel_id)
    except:
        raise InvalidObjectIdException("dm_channel")
    
    # Check if user has access to this DM channel
    dm_channel = await db.dm_channels.find_one({"_id": dm_channel_object_id})
    if not dm_channel:
        raise HTTPException(status_code=404, detail="DM channel not found")
    
    user_id_str = str(current_user.id)
    if user_id_str not in dm_channel["participants"]:
        raise HTTPException(status_code=403, detail="Access denied to DM channel")
    
    # Create message
    message_dict = {
        "content": message_data.content,
        "dm_channel_id": dm_channel_object_id,
        "author_id": current_user.id,
        "attachments": message_data.attachments,
        "created_at": datetime.utcnow()
    }
    
    result = await db.direct_messages.insert_one(message_dict)
    
    # Update last_message_at in channel
    await db.dm_channels.update_one(
        {"_id": dm_channel_object_id},
        {"$set": {"last_message_at": message_dict["created_at"]}}
    )
    
    message_dict["id"] = str(result.inserted_id)
    message_dict["dm_channel_id"] = str(message_dict["dm_channel_id"])
    message_dict["author_id"] = str(message_dict["author_id"])
    message_dict["author_username"] = current_user.username
    message_dict["author_avatar"] = current_user.avatar_url
    
    # Detect @mentions in DM content
    mention_pattern = r'@(\w+)'
    mentioned_usernames = re.findall(mention_pattern, message_dict["content"])
    
    if mentioned_usernames:
        for username in mentioned_usernames:
            # Find user by username (case-insensitive)
            mentioned_user = await db.users.find_one({"username": {"$regex": f"^{username}$", "$options": "i"}})
            
            if mentioned_user and str(mentioned_user["_id"]) != current_user.id:
                mentioned_user_id = str(mentioned_user["_id"])
                
                # Check if mentioned user is a participant in this DM
                if mentioned_user_id in dm_channel["participants"]:
                    # Create mention record
                    mention_dict = {
                        "message_id": result.inserted_id,
                        "channel_id": dm_channel_object_id,
                        "dm_channel_id": dm_channel_object_id,
                        "mentioned_user_id": mentioned_user_id,
                        "mentioner_id": current_user.id,
                        "mentioner_username": current_user.username,
                        "content": message_dict["content"][:200],
                        "is_read": False,
                        "created_at": datetime.utcnow()
                    }
                    
                    mention_result = await db.mentions.insert_one(mention_dict)
                    
                    # Send real-time notification
                    await manager.send_to_user(
                        mentioned_user_id,
                        {
                            "type": "user_mentioned",
                            "data": {
                                "mention_id": str(mention_result.inserted_id),
                                "message_id": message_dict["id"],
                                "dm_channel_id": dm_channel_id,
                                "mentioner_username": current_user.username,
                                "content": message_dict["content"][:200],
                                "is_dm": True
                            },
                            "timestamp": datetime.utcnow().isoformat()
                        }
                    )
    
    # Broadcast new DM message to all participants
    await manager.broadcast_to_dm(
        dm_channel_id,
        {
            "type": "new_dm_message",
            "dm_channel_id": dm_channel_id,
            "data": {
                "message": {
                    "id": message_dict["id"],
                    "content": message_dict["content"],
                    "dm_channel_id": dm_channel_id,
                    "author_id": message_dict["author_id"],
                    "author_username": current_user.username,
                    "author_avatar": current_user.avatar_url,
                    "attachments": message_dict["attachments"],
                    "created_at": message_dict["created_at"].isoformat()
                }
            },
            "timestamp": datetime.utcnow().isoformat()
        }
    )
    
    return DirectMessageResponse(**message_dict)


@router.get("/channels/{dm_channel_id}/recipient", response_model=UserResponse)
async def get_dm_recipient(
    dm_channel_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Get the other user in a DM channel"""
    db = get_database()
    
    try:
        dm_channel_object_id = ObjectId(dm_channel_id)
    except:
        raise InvalidObjectIdException("dm_channel")
    
    # Get DM channel
    dm_channel = await db.dm_channels.find_one({"_id": dm_channel_object_id})
    if not dm_channel:
        raise HTTPException(status_code=404, detail="DM channel not found")
    
    user_id_str = str(current_user.id)
    if user_id_str not in dm_channel["participants"]:
        raise HTTPException(status_code=403, detail="Access denied to DM channel")
    
    # Get the other participant
    other_user_id_str = next(
        (p for p in dm_channel["participants"] if p != user_id_str),
        None
    )
    
    if not other_user_id_str:
        raise HTTPException(status_code=404, detail="Recipient not found")
    
    # Get user details
    other_user = await db.users.find_one({"_id": ObjectId(other_user_id_str)})
    if not other_user:
        raise HTTPException(status_code=404, detail="User not found")
    
    other_user["id"] = str(other_user["_id"])
    return UserResponse(**other_user)

