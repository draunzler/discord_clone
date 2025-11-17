from fastapi import APIRouter, Depends, HTTPException
from typing import List
from datetime import datetime
from app.models.channel import ChannelCreate, ChannelUpdate, ChannelResponse
from app.models.user import UserInDB
from app.models.category import CategoryCreate, CategoryResponse
from app.core.exceptions import (
    ServerNotFoundException,
    NoAccessToServerException,
    NotServerOwnerException,
    InvalidObjectIdException
)
from app.utils.auth import get_current_user
from app.db.mongo import get_database
from bson import ObjectId
from app.api.routes.ws import broadcast_server_event, broadcast_channel_event

router = APIRouter(prefix="/api/servers", tags=["channels"])


async def check_server_access(server_id: str, user: UserInDB):
    """Check if user has access to the server"""
    db = get_database()
    
    try:
        server_object_id = ObjectId(server_id)
    except:
        raise InvalidObjectIdException("server")
    
    server = await db.servers.find_one({"_id": server_object_id})
    if not server:
        raise ServerNotFoundException()
    
    # Check if user has access to this server
    if user.id not in server["members"] and user.id != server["owner_id"]:
        raise NoAccessToServerException()
    
    return server


@router.get("/{server_id}/channels", response_model=List[ChannelResponse])
async def get_server_channels(
    server_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Get all channels in a server"""
    # Special case: @me is for direct messages, not server channels
    if server_id == "@me":
        # Return empty list for DM context - DMs should use /api/dm/channels endpoint
        return []
    db = get_database()
    # Check server access
    server = await check_server_access(server_id, current_user)
    # Get channels for this server
    channels_cursor = db.channels.find({"server_id": server["_id"]})
    channels = []
    async for channel in channels_cursor:
        channel["id"] = str(channel["_id"])
        channel["server_id"] = str(channel["server_id"])
        if channel.get("category"):
            category = await db.categories.find_one({"_id": channel["category"]})
            channel["category_id"] = str(channel["category"])
            channel["category"] = category["name"] if category else None
        else:
            channel["category_id"] = None
            channel["category"] = None
        channels.append(ChannelResponse(**channel))
    return channels


@router.post("/{server_id}/channels", response_model=ChannelResponse)
async def create_channel(
    server_id: str,
    channel_data: ChannelCreate,
    current_user: UserInDB = Depends(get_current_user)
):
    """Create a new channel in a server"""
    db = get_database()

    # Check server access and ownership
    server = await check_server_access(server_id, current_user)

    # Only server owner can create channels
    if current_user.id != server["owner_id"]:
        raise NotServerOwnerException()

    # Validate category ID if provided
    category_id = None
    if channel_data.category:
        try:
            category_object_id = ObjectId(channel_data.category)
        except:
            raise InvalidObjectIdException("category")

        # Ensure category exists and belongs to the server
        category = await db.categories.find_one({"_id": category_object_id, "server_id": server["_id"]})
        if not category:
            raise HTTPException(status_code=404, detail="Category not found or does not belong to this server")

        category_id = category_object_id

    # Create channel document
    channel_dict = {
        "name": channel_data.name,
        "server_id": server["_id"],
        "type": channel_data.type,
        "category": category_id,  # Assign category ID
        "created_at": datetime.utcnow()
    }

    result = await db.channels.insert_one(channel_dict)
    channel_dict["id"] = str(result.inserted_id)
    channel_dict["server_id"] = str(channel_dict["server_id"])
    if category_id:
        channel_dict["category"] = str(category_id)

    return ChannelResponse(**channel_dict)


@router.patch("/{server_id}/channels/{channel_id}", response_model=ChannelResponse)
async def update_channel(
    server_id: str,
    channel_id: str,
    channel_update: ChannelUpdate,
    current_user: UserInDB = Depends(get_current_user)
):
    """Update a channel's properties (e.g., name, category)"""
    db = get_database()
    
    # Check server access and ownership
    server = await check_server_access(server_id, current_user)
    
    # Only server owner can update channels
    if current_user.id != server["owner_id"]:
        raise NotServerOwnerException()
    
    try:
        channel_object_id = ObjectId(channel_id)
    except:
        raise InvalidObjectIdException("channel")
    
    # Get the channel
    channel = await db.channels.find_one({"_id": channel_object_id})
    if not channel:
        raise HTTPException(status_code=404, detail="Channel not found")
    
    # Verify channel belongs to this server
    if channel["server_id"] != server["_id"]:
        raise HTTPException(status_code=403, detail="Channel does not belong to this server")
    
    # Build update dict
    update_data = {}
    if channel_update.name is not None:
        update_data["name"] = channel_update.name
    if channel_update.category is not None:
        # Validate category ID
        try:
            category_object_id = ObjectId(channel_update.category)
        except:
            raise InvalidObjectIdException("category")

        # Ensure category exists and belongs to the server
        category = await db.categories.find_one({"_id": category_object_id, "server_id": server["_id"]})
        if not category:
            raise HTTPException(status_code=404, detail="Category not found or does not belong to this server")

        update_data["category"] = category_object_id
    
    if not update_data:
        # Nothing to update
        channel["id"] = str(channel["_id"])
        channel["server_id"] = str(channel["server_id"])
        return ChannelResponse(**channel)
    
    # Update channel
    await db.channels.update_one(
        {"_id": channel_object_id},
        {"$set": update_data}
    )
    
    # Get updated channel
    updated_channel = await db.channels.find_one({"_id": channel_object_id})
    updated_channel["id"] = str(updated_channel["_id"])
    updated_channel["server_id"] = str(updated_channel["server_id"])
    
    if "category" in update_data:
        await broadcast_channel_event(channel_id, "channel_updated", {
            "id": str(channel["_id"]),
            "name": channel["name"],
            "category": str(update_data["category"])
        })
    
    return ChannelResponse(**updated_channel)


@router.post("/{server_id}/categories", response_model=CategoryResponse)
async def create_category(
    server_id: str,
    category_data: CategoryCreate,
    current_user: UserInDB = Depends(get_current_user)
):
    """Create a new category in a server"""
    db = get_database()

    # Check server access and ownership
    server = await check_server_access(server_id, current_user)

    # Only server owner can create categories
    if current_user.id != server["owner_id"]:
        raise NotServerOwnerException()

    # Create category document
    category_dict = {
        "name": category_data.name,
        "server_id": server["_id"],
        "created_at": datetime.utcnow()
    }

    result = await db.categories.insert_one(category_dict)
    category_dict["id"] = str(result.inserted_id)
    category_dict["server_id"] = str(category_dict["server_id"])

    await broadcast_server_event(server_id, "category_created", {
        "id": category_dict["id"],
        "name": category_dict["name"],
        "server_id": category_dict["server_id"]
    })

    return CategoryResponse(**category_dict)

