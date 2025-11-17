from fastapi import APIRouter, Depends, Query, Request
from typing import Optional
from datetime import datetime
import re
from app.models.message import MessageCreate, MessageUpdate, ReactionAdd, MessageResponse, MessagesListResponse
from app.models.user import UserInDB
from app.core.exceptions import (
    ChannelNotFoundException,
    ServerNotFoundException,
    NoAccessToChannelException,
    InvalidObjectIdException,
    BadRequestException
)
from app.utils.auth import get_current_user
from app.utils.pagination import get_cursor_filter, get_next_cursor, convert_messages_to_response
from app.utils.rate_limiter import rate_limiter
from app.db.mongo import get_database
from bson import ObjectId
from app.api.routes.ws import broadcast_channel_event, manager

router = APIRouter(prefix="/api/channels", tags=["messages"])


async def check_channel_access(channel_id: str, user: UserInDB):
    """Check if user has access to the channel"""
    db = get_database()
    
    try:
        channel_object_id = ObjectId(channel_id)
    except:
        raise InvalidObjectIdException("channel")
    
    # Get channel
    channel = await db.channels.find_one({"_id": channel_object_id})
    if not channel:
        raise ChannelNotFoundException()
    
    # Check if user has access to the server containing this channel
    server = await db.servers.find_one({"_id": channel["server_id"]})
    if not server:
        raise ServerNotFoundException()
    
    if user.id not in server["members"] and user.id != server["owner_id"]:
        raise NoAccessToChannelException()
    
    return channel


@router.get("/{channel_id}/messages", response_model=MessagesListResponse)
async def get_channel_messages(
    channel_id: str,
    cursor: Optional[str] = Query(None),
    limit: int = Query(50, le=100, ge=1),
    current_user: UserInDB = Depends(get_current_user)
):
    """Get paginated messages from a channel"""
    db = get_database()
    
    # Check channel access
    channel = await check_channel_access(channel_id, current_user)
    
    # Build query with cursor filter
    query_filter = {"channel_id": channel["_id"]}
    cursor_filter = get_cursor_filter(cursor)
    query_filter.update(cursor_filter)
    
    # Get messages with pagination
    messages_cursor = db.messages.find(query_filter).sort("_id", -1).limit(limit + 1)
    
    messages_list = []
    async for message in messages_cursor:
        messages_list.append(message)
    
    # Check if there are more messages
    has_more = len(messages_list) > limit
    if has_more:
        messages_list = messages_list[:-1]  # Remove the extra message
    
    # Convert to response format
    response_messages = await convert_messages_to_response(messages_list, db)
    
    # Get next cursor
    next_cursor = None
    if has_more and response_messages:
        next_cursor = response_messages[-1].id
    
    return MessagesListResponse(
        messages=response_messages,
        next_cursor=next_cursor,
        has_more=has_more
    )


@router.post("/{channel_id}/messages", response_model=MessageResponse)
async def create_message(
    channel_id: str,
    message_data: MessageCreate,
    request: Request,
    current_user: UserInDB = Depends(get_current_user)
):
    """Create a new message in a channel"""
    db = get_database()
    
    # Check rate limit
    rate_limiter.check_rate_limit(request, "message_create")
    
    # Check channel access
    channel = await check_channel_access(channel_id, current_user)
    
    # Validate reply_to if provided
    reply_to_id = None
    if message_data.reply_to:
        try:
            reply_to_id = ObjectId(message_data.reply_to)
            # Verify the reply target exists in the same channel
            reply_target = await db.messages.find_one({
                "_id": reply_to_id,
                "channel_id": channel["_id"]
            })
            if not reply_target:
                raise BadRequestException("Reply target message not found in this channel")
        except:
            raise InvalidObjectIdException("reply target")
    
    # Create message document
    message_dict = {
        "content": message_data.content,
        "channel_id": channel["_id"],
        "author_id": current_user.id,
        "attachments": message_data.attachments,
        "created_at": datetime.utcnow(),
        "edited_at": None,
        "reply_to": reply_to_id
    }
    
    result = await db.messages.insert_one(message_dict)
    message_dict["id"] = str(result.inserted_id)
    message_dict["channel_id"] = str(message_dict["channel_id"])
    message_dict["author_id"] = str(message_dict["author_id"])
    message_dict["author_username"] = current_user.username
    message_dict["author_avatar"] = current_user.avatar_url
    if message_dict["reply_to"]:
        message_dict["reply_to"] = str(message_dict["reply_to"])
    
    # Detect @mentions in the message content
    mention_pattern = r'@(\w+)'
    mentioned_usernames = re.findall(mention_pattern, message_dict["content"])
    
    if mentioned_usernames:
        # Get server info for this channel
        server = await db.servers.find_one({"_id": channel["server_id"]})
        
        # Get user's roles and check for mention_everyone permission
        user_id_str = str(current_user.id)
        user_role_ids = server.get("member_roles", {}).get(user_id_str, [])
        has_mention_everyone_permission = server["owner_id"] == current_user.id  # Owner has all permissions
        
        # Check user's roles for mention_everyone permission
        if not has_mention_everyone_permission and user_role_ids:
            for role_id_str in user_role_ids:
                role = await db.roles.find_one({"_id": ObjectId(role_id_str)})
                if role:
                    permissions = role.get("permissions", {})
                    if permissions.get("administrator") or permissions.get("mention_everyone"):
                        has_mention_everyone_permission = True
                        break
        
        for username in mentioned_usernames:
            # Handle @everyone mention
            if username.lower() == "everyone":
                if has_mention_everyone_permission:
                    # Mention all server members
                    for member_id in server["members"]:
                        member_id_str = str(member_id)
                        if member_id_str != current_user.id:  # Don't mention yourself
                            mention_dict = {
                                "message_id": result.inserted_id,
                                "channel_id": channel["_id"],
                                "server_id": channel["server_id"],
                                "mentioned_user_id": member_id_str,
                                "mentioner_id": current_user.id,
                                "mentioner_username": current_user.username,
                                "content": message_dict["content"][:200],
                                "is_read": False,
                                "created_at": datetime.utcnow()
                            }
                            
                            mention_result = await db.mentions.insert_one(mention_dict)
                            
                            # Send real-time notification
                            await manager.send_to_user(
                                member_id_str,
                                {
                                    "type": "user_mentioned",
                                    "data": {
                                        "mention_id": str(mention_result.inserted_id),
                                        "message_id": message_dict["id"],
                                        "channel_id": channel_id,
                                        "server_id": str(channel["server_id"]),
                                        "server_name": server["name"] if server else None,
                                        "mentioner_username": current_user.username,
                                        "content": message_dict["content"][:200],
                                        "mention_type": "everyone"
                                    },
                                    "timestamp": datetime.utcnow().isoformat()
                                }
                            )
                continue  # Skip regular user lookup for @everyone
            
            # Handle @here mention (online users only)
            if username.lower() == "here":
                if has_mention_everyone_permission:
                    # Get online members from WebSocket manager
                    for member_id in server["members"]:
                        member_id_str = str(member_id)
                        if member_id_str != current_user.id and manager.is_user_online(member_id_str):
                            mention_dict = {
                                "message_id": result.inserted_id,
                                "channel_id": channel["_id"],
                                "server_id": channel["server_id"],
                                "mentioned_user_id": member_id_str,
                                "mentioner_id": current_user.id,
                                "mentioner_username": current_user.username,
                                "content": message_dict["content"][:200],
                                "is_read": False,
                                "created_at": datetime.utcnow()
                            }
                            
                            mention_result = await db.mentions.insert_one(mention_dict)
                            
                            # Send real-time notification
                            await manager.send_to_user(
                                member_id_str,
                                {
                                    "type": "user_mentioned",
                                    "data": {
                                        "mention_id": str(mention_result.inserted_id),
                                        "message_id": message_dict["id"],
                                        "channel_id": channel_id,
                                        "server_id": str(channel["server_id"]),
                                        "server_name": server["name"] if server else None,
                                        "mentioner_username": current_user.username,
                                        "content": message_dict["content"][:200],
                                        "mention_type": "here"
                                    },
                                    "timestamp": datetime.utcnow().isoformat()
                                }
                            )
                continue  # Skip regular user lookup for @here
            
            # Find user by username (case-insensitive)
            mentioned_user = await db.users.find_one({"username": {"$regex": f"^{username}$", "$options": "i"}})
            
            if mentioned_user and str(mentioned_user["_id"]) != current_user.id:
                # Don't mention yourself
                mentioned_user_id = str(mentioned_user["_id"])
                
                # Check if user is in this server
                if mentioned_user_id in [str(m) for m in server["members"]] or mentioned_user_id == str(server["owner_id"]):
                    # Create mention record
                    mention_dict = {
                        "message_id": result.inserted_id,
                        "channel_id": channel["_id"],
                        "server_id": channel["server_id"],
                        "mentioned_user_id": mentioned_user_id,
                        "mentioner_id": current_user.id,
                        "mentioner_username": current_user.username,
                        "content": message_dict["content"][:200],  # Store snippet
                        "is_read": False,
                        "created_at": datetime.utcnow()
                    }
                    
                    mention_result = await db.mentions.insert_one(mention_dict)
                    
                    # Send real-time notification to mentioned user via WebSocket
                    await manager.send_to_user(
                        mentioned_user_id,
                        {
                            "type": "user_mentioned",
                            "data": {
                                "mention_id": str(mention_result.inserted_id),
                                "message_id": message_dict["id"],
                                "channel_id": channel_id,
                                "server_id": str(channel["server_id"]),
                                "server_name": server["name"] if server else None,
                                "mentioner_username": current_user.username,
                                "content": message_dict["content"][:200]
                            },
                            "timestamp": datetime.utcnow().isoformat()
                        }
                    )
    
    # Broadcast new message to all users in the channel
    await broadcast_channel_event(
        channel_id,
        "new_message",
        {
            "message": {
                "id": message_dict["id"],
                "content": message_dict["content"],
                "channel_id": channel_id,
                "author_id": message_dict["author_id"],
                "author_username": current_user.username,
                "author_avatar": current_user.avatar_url,
                "attachments": message_dict["attachments"],
                "created_at": message_dict["created_at"].isoformat(),
                "edited_at": None,
                "reply_to": str(message_dict["reply_to"]) if message_dict["reply_to"] else None,
                "reactions": message_dict.get("reactions", []),
                "pinned": message_dict.get("pinned", False)
            }
        }
    )
    
    return MessageResponse(**message_dict)


@router.patch("/{channel_id}/messages/{message_id}", response_model=MessageResponse)
async def update_message(
    channel_id: str,
    message_id: str,
    message_update: MessageUpdate,
    current_user: UserInDB = Depends(get_current_user)
):
    """Edit a message"""
    db = get_database()
    
    # Check channel access
    await check_channel_access(channel_id, current_user)
    
    try:
        message_object_id = ObjectId(message_id)
    except:
        raise InvalidObjectIdException("message")
    
    # Get the message
    message = await db.messages.find_one({"_id": message_object_id})
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")
    
    # Check if user is the author
    if str(message["author_id"]) != str(current_user.id):
        raise HTTPException(status_code=403, detail="You can only edit your own messages")
    
    # Update the message
    await db.messages.update_one(
        {"_id": message_object_id},
        {
            "$set": {
                "content": message_update.content,
                "edited_at": datetime.utcnow()
            }
        }
    )
    
    # Get updated message
    updated_message = await db.messages.find_one({"_id": message_object_id})
    updated_message["id"] = str(updated_message["_id"])
    updated_message["channel_id"] = str(updated_message["channel_id"])
    updated_message["author_id"] = str(updated_message["author_id"])
    updated_message["author_username"] = current_user.username
    updated_message["author_avatar"] = current_user.avatar_url
    if updated_message.get("reply_to"):
        updated_message["reply_to"] = str(updated_message["reply_to"])
    
    # Broadcast update via WebSocket
    await broadcast_channel_event(
        channel_id,
        "message_updated",
        {
            "message": {
                "id": updated_message["id"],
                "content": updated_message["content"],
                "edited_at": updated_message["edited_at"].isoformat() if updated_message.get("edited_at") else None,
            }
        }
    )
    
    return MessageResponse(**updated_message)


@router.delete("/{channel_id}/messages/{message_id}")
async def delete_message(
    channel_id: str,
    message_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Delete a message"""
    db = get_database()
    
    # Check channel access
    channel = await check_channel_access(channel_id, current_user)
    
    try:
        message_object_id = ObjectId(message_id)
    except:
        raise InvalidObjectIdException("message")
    
    # Get the message
    message = await db.messages.find_one({"_id": message_object_id})
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")
    
    # Check if user is the author or server owner
    server = await db.servers.find_one({"_id": channel["server_id"]})
    is_author = str(message["author_id"]) == str(current_user.id)
    is_server_owner = str(server["owner_id"]) == str(current_user.id) if server else False
    
    if not (is_author or is_server_owner):
        raise HTTPException(status_code=403, detail="You can only delete your own messages or you must be the server owner")
    
    # Delete the message
    await db.messages.delete_one({"_id": message_object_id})
    
    # Delete associated mentions
    await db.mentions.delete_many({"message_id": message_object_id})
    
    # Broadcast delete via WebSocket
    await broadcast_channel_event(
        channel_id,
        "message_deleted",
        {"message_id": message_id}
    )
    
    return {"success": True, "message": "Message deleted"}


@router.post("/{channel_id}/messages/{message_id}/reactions", response_model=MessageResponse)
async def add_reaction(
    channel_id: str,
    message_id: str,
    reaction_data: ReactionAdd,
    current_user: UserInDB = Depends(get_current_user)
):
    """Add a reaction to a message"""
    db = get_database()
    
    # Check channel access
    await check_channel_access(channel_id, current_user)
    
    try:
        message_object_id = ObjectId(message_id)
    except:
        raise InvalidObjectIdException("message")
    
    # Get the message
    message = await db.messages.find_one({"_id": message_object_id})
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")
    
    user_id_str = str(current_user.id)
    reactions = message.get("reactions", [])
    
    # Check if reaction already exists
    reaction_exists = False
    for reaction in reactions:
        if reaction["emoji"] == reaction_data.emoji:
            if user_id_str not in reaction["users"]:
                reaction["users"].append(user_id_str)
            reaction_exists = True
            break
    
    if not reaction_exists:
        reactions.append({"emoji": reaction_data.emoji, "users": [user_id_str]})
    
    # Update message with new reactions
    await db.messages.update_one(
        {"_id": message_object_id},
        {"$set": {"reactions": reactions}}
    )
    
    # Get updated message
    updated_message = await db.messages.find_one({"_id": message_object_id})
    updated_message["id"] = str(updated_message["_id"])
    updated_message["channel_id"] = str(updated_message["channel_id"])
    updated_message["author_id"] = str(updated_message["author_id"])
    updated_message["author_username"] = current_user.username
    updated_message["author_avatar"] = current_user.avatar_url
    if updated_message.get("reply_to"):
        updated_message["reply_to"] = str(updated_message["reply_to"])
    
    # Broadcast reaction via WebSocket
    await broadcast_channel_event(
        channel_id,
        "reaction_added",
        {
            "message_id": message_id,
            "reactions": reactions
        }
    )
    
    return MessageResponse(**updated_message)


@router.delete("/{channel_id}/messages/{message_id}/reactions/{emoji}")
async def remove_reaction(
    channel_id: str,
    message_id: str,
    emoji: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Remove a reaction from a message"""
    db = get_database()
    
    # Check channel access
    await check_channel_access(channel_id, current_user)
    
    try:
        message_object_id = ObjectId(message_id)
    except:
        raise InvalidObjectIdException("message")
    
    # Get the message
    message = await db.messages.find_one({"_id": message_object_id})
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")
    
    user_id_str = str(current_user.id)
    reactions = message.get("reactions", [])
    
    # Remove user from reaction
    updated_reactions = []
    for reaction in reactions:
        if reaction["emoji"] == emoji:
            if user_id_str in reaction["users"]:
                reaction["users"].remove(user_id_str)
            if reaction["users"]:  # Only keep reaction if it still has users
                updated_reactions.append(reaction)
        else:
            updated_reactions.append(reaction)
    
    # Update message with new reactions
    await db.messages.update_one(
        {"_id": message_object_id},
        {"$set": {"reactions": updated_reactions}}
    )
    
    # Broadcast reaction removal via WebSocket
    await broadcast_channel_event(
        channel_id,
        "reaction_removed",
        {
            "message_id": message_id,
            "reactions": updated_reactions
        }
    )
    
    return {"success": True, "reactions": updated_reactions}


@router.post("/{channel_id}/messages/{message_id}/pin")
async def pin_message(
    channel_id: str,
    message_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Pin a message"""
    db = get_database()
    
    # Check channel access
    channel = await check_channel_access(channel_id, current_user)
    
    try:
        message_object_id = ObjectId(message_id)
    except:
        raise InvalidObjectIdException("message")
    
    # Get the message
    message = await db.messages.find_one({"_id": message_object_id})
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")
    
    # Check if user is server owner or has permissions (simplified - just check owner for now)
    server = await db.servers.find_one({"_id": channel["server_id"]})
    is_server_owner = str(server["owner_id"]) == str(current_user.id) if server else False
    
    if not is_server_owner:
        raise HTTPException(status_code=403, detail="Only server owners can pin messages")
    
    # Toggle pin status
    new_pinned_status = not message.get("pinned", False)
    
    await db.messages.update_one(
        {"_id": message_object_id},
        {"$set": {"pinned": new_pinned_status}}
    )
    
    # Broadcast pin status via WebSocket
    await broadcast_channel_event(
        channel_id,
        "message_pinned" if new_pinned_status else "message_unpinned",
        {
            "message_id": message_id,
            "pinned": new_pinned_status
        }
    )
    
    return {"success": True, "pinned": new_pinned_status}

