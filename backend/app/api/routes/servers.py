from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from typing import List
from datetime import datetime
from app.models.server import ServerCreate, ServerUpdate, ServerResponse, CustomEmoji
from app.models.mention import ServerMentionSummary
from app.models.user import UserInDB
from app.core.exceptions import (
    ServerNotFoundException,
    NoAccessToServerException,
    InvalidObjectIdException
)
from app.utils.auth import get_current_user
from app.db.mongo import get_database
from bson import ObjectId
import uuid
import os
from pathlib import Path

router = APIRouter(prefix="/api/servers", tags=["servers"])


@router.get("/", response_model=List[ServerResponse])
async def get_user_servers(current_user: UserInDB = Depends(get_current_user)):
    """Get all servers the current user is a member of"""
    db = get_database()
    
    # Find servers where user is either owner or member
    servers_cursor = db.servers.find({
        "$or": [
            {"owner_id": current_user.id},
            {"members": current_user.id}
        ]
    })
    
    servers = []
    async for server in servers_cursor:
        server["id"] = str(server["_id"])
        server["owner_id"] = str(server["owner_id"])
        server["members"] = [str(member_id) for member_id in server["members"]]
        servers.append(ServerResponse(**server))
    
    return servers


@router.post("/", response_model=ServerResponse)
async def create_server(
    server_data: ServerCreate,
    current_user: UserInDB = Depends(get_current_user)
):
    """Create a new server"""
    db = get_database()
    
    # Create server document
    server_dict = {
        "name": server_data.name,
        "owner_id": current_user.id,
        "members": [current_user.id],  # Owner is automatically a member
        "icon_url": None,  # Initialize icon_url field
        "created_at": datetime.utcnow()
    }
    
    result = await db.servers.insert_one(server_dict)
    server_dict["id"] = str(result.inserted_id)
    server_dict["owner_id"] = str(server_dict["owner_id"])
    server_dict["members"] = [str(member_id) for member_id in server_dict["members"]]
    
    # Create a default "general" channel for the server
    default_channel = {
        "name": "general",
        "server_id": result.inserted_id,
        "type": "text",
        "created_at": datetime.utcnow()
    }
    await db.channels.insert_one(default_channel)
    
    return ServerResponse(**server_dict)


@router.get("/@me", response_model=List[ServerMentionSummary])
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


@router.get("/{server_id}", response_model=ServerResponse)
async def get_server(
    server_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Get server details"""
    db = get_database()
    
    try:
        server_object_id = ObjectId(server_id)
    except:
        raise InvalidObjectIdException("server")
    
    server = await db.servers.find_one({"_id": server_object_id})
    if not server:
        raise ServerNotFoundException()
    
    # Check if user has access to this server
    if current_user.id not in server["members"] and current_user.id != server["owner_id"]:
        raise NoAccessToServerException()
    
    server["id"] = str(server["_id"])
    server["owner_id"] = str(server["owner_id"])
    server["members"] = [str(member_id) for member_id in server["members"]]
    
    return ServerResponse(**server)


@router.patch("/{server_id}", response_model=ServerResponse)
async def update_server(
    server_id: str,
    server_update: ServerUpdate,
    current_user: UserInDB = Depends(get_current_user)
):
    """Update server details (owner only)"""
    db = get_database()
    
    try:
        server_object_id = ObjectId(server_id)
    except:
        raise InvalidObjectIdException("server")
    
    # Get server
    server = await db.servers.find_one({"_id": server_object_id})
    if not server:
        raise ServerNotFoundException()
    
    # Check if user is the owner
    if current_user.id != server["owner_id"]:
        raise HTTPException(status_code=403, detail="Only the server owner can update server settings")
    
    # Build update dict
    update_data = {}
    if server_update.name is not None:
        update_data["name"] = server_update.name
    if server_update.icon_url is not None:
        update_data["icon_url"] = server_update.icon_url
    
    if not update_data:
        # Nothing to update
        server["id"] = str(server["_id"])
        server["owner_id"] = str(server["owner_id"])
        server["members"] = [str(member_id) for member_id in server["members"]]
        return ServerResponse(**server)
    
    # Update server
    await db.servers.update_one(
        {"_id": server_object_id},
        {"$set": update_data}
    )
    
    # Get updated server
    updated_server = await db.servers.find_one({"_id": server_object_id})
    updated_server["id"] = str(updated_server["_id"])
    updated_server["owner_id"] = str(updated_server["owner_id"])
    updated_server["members"] = [str(member_id) for member_id in updated_server["members"]]
    
    return ServerResponse(**updated_server)


@router.post("/{server_id}/emojis")
async def upload_custom_emoji(
    server_id: str,
    name: str = Form(...),
    file: UploadFile = File(...),
    current_user: UserInDB = Depends(get_current_user)
):
    """Upload a custom emoji for the server"""
    db = get_database()
    
    # Validate server_id
    try:
        server_object_id = ObjectId(server_id)
    except:
        raise InvalidObjectIdException("server_id")
    
    # Get server
    server = await db.servers.find_one({"_id": server_object_id})
    if not server:
        raise ServerNotFoundException()
    
    # Check if user is owner or has permission
    if str(server["owner_id"]) != str(current_user.id):
        raise HTTPException(status_code=403, detail="Only server owner can upload custom emojis")
    
    # Validate file type (allow PNG, JPG, GIF)
    allowed_types = ["image/png", "image/jpeg", "image/jpg", "image/gif"]
    if not file.content_type or file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="File must be a PNG, JPG, or GIF image")
    
    # Validate emoji name
    if not name or len(name) > 32:
        raise HTTPException(status_code=400, detail="Emoji name must be 1-32 characters")
    
    # Check if emoji name already exists
    existing_emojis = server.get("custom_emojis", [])
    if any(emoji["name"] == name for emoji in existing_emojis):
        raise HTTPException(status_code=400, detail="Emoji with this name already exists")
    
    # Check emoji limit (50 per server)
    if len(existing_emojis) >= 50:
        raise HTTPException(status_code=400, detail="Server has reached the maximum limit of 50 custom emojis")
    
    # Save file
    upload_dir = Path("uploads/emojis")
    upload_dir.mkdir(parents=True, exist_ok=True)
    
    file_extension = Path(file.filename or "emoji.png").suffix
    unique_filename = f"{uuid.uuid4()}{file_extension}"
    file_path = upload_dir / unique_filename
    
    with open(file_path, "wb") as f:
        content = await file.read()
        f.write(content)
    
    # Create emoji entry
    emoji_id = str(uuid.uuid4())
    emoji = CustomEmoji(
        id=emoji_id,
        name=name,
        url=f"/api/servers/emojis/files/{unique_filename}",
        created_at=datetime.utcnow(),
        created_by=str(current_user.id)
    )
    
    # Add emoji to server
    await db.servers.update_one(
        {"_id": server_object_id},
        {"$push": {"custom_emojis": emoji.model_dump()}}
    )
    
    return {"success": True, "emoji": emoji}


@router.delete("/{server_id}/emojis/{emoji_id}")
async def delete_custom_emoji(
    server_id: str,
    emoji_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Delete a custom emoji from the server"""
    db = get_database()
    
    # Validate server_id
    try:
        server_object_id = ObjectId(server_id)
    except:
        raise InvalidObjectIdException("server_id")
    
    # Get server
    server = await db.servers.find_one({"_id": server_object_id})
    if not server:
        raise ServerNotFoundException()
    
    # Check if user is owner or has permission
    if str(server["owner_id"]) != str(current_user.id):
        raise HTTPException(status_code=403, detail="Only server owner can delete custom emojis")
    
    # Find emoji and delete file
    emoji_to_delete = None
    for emoji in server.get("custom_emojis", []):
        if emoji["id"] == emoji_id:
            emoji_to_delete = emoji
            break
    
    if not emoji_to_delete:
        raise HTTPException(status_code=404, detail="Emoji not found")
    
    # Delete file
    # Extract filename from URL (e.g., /api/servers/emojis/files/filename.png -> filename.png)
    emoji_url = emoji_to_delete["url"]
    filename = emoji_url.split("/")[-1]
    file_path = Path("uploads/emojis") / filename
    if file_path.exists():
        file_path.unlink()
    
    # Remove emoji from server
    await db.servers.update_one(
        {"_id": server_object_id},
        {"$pull": {"custom_emojis": {"id": emoji_id}}}
    )
    
    return {"success": True, "message": "Emoji deleted successfully"}


@router.get("/emojis/files/{filename}")
async def get_emoji_file(filename: str):
    """Serve emoji files"""
    file_path = Path("uploads/emojis") / filename
    
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Emoji file not found")
    
    # Determine media type based on file extension
    extension = file_path.suffix.lower()
    media_types = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".gif": "image/gif"
    }
    media_type = media_types.get(extension, "application/octet-stream")
    
    return FileResponse(
        path=file_path,
        filename=filename,
        media_type=media_type
    )

