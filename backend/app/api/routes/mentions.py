from fastapi import APIRouter, Depends
from typing import List
from datetime import datetime
from app.models.mention import MentionResponse, ServerMentionSummary, ChannelMentionSummary
from app.models.user import UserInDB
from app.utils.auth import get_current_user
from app.db.mongo import get_database
from bson import ObjectId

router = APIRouter(prefix="/api/mentions", tags=["mentions"])


@router.get("/servers", response_model=List[ServerMentionSummary])
async def get_servers_with_mentions(
    current_user: UserInDB = Depends(get_current_user)
):
    """Get all servers where the user has unread mentions"""
    db = get_database()
    
    # Find all unread mentions for the user
    mentions_cursor = db.mentions.find({
        "mentioned_user_id": current_user.id,
        "is_read": False,
        "server_id": {"$exists": True, "$ne": None}
    })
    
    # Group by server and count
    server_mentions = {}
    async for mention in mentions_cursor:
        server_id = str(mention["server_id"])
        
        if server_id not in server_mentions:
            # Get server details
            server = await db.servers.find_one({"_id": mention["server_id"]})
            if server:
                server_mentions[server_id] = {
                    "server_id": server_id,
                    "server_name": server["name"],
                    "unread_mention_count": 0,
                    "last_mention_at": mention["created_at"]
                }
        
        if server_id in server_mentions:
            server_mentions[server_id]["unread_mention_count"] += 1
            if mention["created_at"] > server_mentions[server_id]["last_mention_at"]:
                server_mentions[server_id]["last_mention_at"] = mention["created_at"]
    
    # Convert to list and sort by last mention time
    result = [ServerMentionSummary(**data) for data in server_mentions.values()]
    result.sort(key=lambda x: x.last_mention_at, reverse=True)
    
    return result


@router.get("/unread", response_model=List[MentionResponse])
async def get_unread_mentions(
    current_user: UserInDB = Depends(get_current_user),
    limit: int = 50
):
    """Get all unread mentions for the current user"""
    db = get_database()
    
    mentions_cursor = db.mentions.find({
        "mentioned_user_id": current_user.id,
        "is_read": False
    }).sort("created_at", -1).limit(limit)
    
    mentions = []
    async for mention in mentions_cursor:
        mention["id"] = str(mention["_id"])
        mention["message_id"] = str(mention["message_id"])
        mention["channel_id"] = str(mention["channel_id"])
        if mention.get("server_id"):
            mention["server_id"] = str(mention["server_id"])
        if mention.get("dm_channel_id"):
            mention["dm_channel_id"] = str(mention["dm_channel_id"])
        mention["mentioned_user_id"] = str(mention["mentioned_user_id"])
        mention["mentioner_id"] = str(mention["mentioner_id"])
        mentions.append(MentionResponse(**mention))
    
    return mentions


@router.post("/{mention_id}/read")
async def mark_mention_as_read(
    mention_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Mark a mention as read"""
    db = get_database()
    
    try:
        mention_object_id = ObjectId(mention_id)
    except:
        return {"error": "Invalid mention ID"}
    
    result = await db.mentions.update_one(
        {
            "_id": mention_object_id,
            "mentioned_user_id": current_user.id
        },
        {"$set": {"is_read": True}}
    )
    
    if result.modified_count > 0:
        return {"message": "Mention marked as read"}
    return {"message": "Mention not found or already read"}


@router.get("/channels/{server_id}", response_model=List[ChannelMentionSummary])
async def get_channels_with_mentions(
    server_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Get all channels in a server where the user has unread mentions"""
    db = get_database()
    
    try:
        server_object_id = ObjectId(server_id)
    except:
        return []
    
    # Find all unread mentions for the user in this server
    mentions_cursor = db.mentions.find({
        "mentioned_user_id": current_user.id,
        "is_read": False,
        "server_id": server_object_id
    })
    
    # Group by channel and count
    channel_mentions = {}
    async for mention in mentions_cursor:
        channel_id = str(mention["channel_id"])
        
        if channel_id not in channel_mentions:
            # Get channel details
            channel = await db.channels.find_one({"_id": mention["channel_id"]})
            if channel:
                channel_mentions[channel_id] = {
                    "channel_id": channel_id,
                    "channel_name": channel["name"],
                    "unread_mention_count": 0,
                    "last_mention_at": mention["created_at"]
                }
        
        if channel_id in channel_mentions:
            channel_mentions[channel_id]["unread_mention_count"] += 1
            if mention["created_at"] > channel_mentions[channel_id]["last_mention_at"]:
                channel_mentions[channel_id]["last_mention_at"] = mention["created_at"]
    
    # Convert to list and sort by last mention time
    result = [ChannelMentionSummary(**data) for data in channel_mentions.values()]
    result.sort(key=lambda x: x.last_mention_at, reverse=True)
    
    return result


@router.post("/channel/{channel_id}/read-all")
async def mark_channel_mentions_as_read(
    channel_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Mark all mentions in a channel as read"""
    db = get_database()
    
    try:
        channel_object_id = ObjectId(channel_id)
    except:
        return {"error": "Invalid channel ID"}
    
    result = await db.mentions.update_many(
        {
            "channel_id": channel_object_id,
            "mentioned_user_id": current_user.id,
            "is_read": False
        },
        {"$set": {"is_read": True}}
    )
    
    return {"message": f"{result.modified_count} mentions marked as read"}

