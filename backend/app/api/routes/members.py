from fastapi import APIRouter, Depends
from typing import List
from app.models.user import UserInDB, UserResponse
from app.core.exceptions import (
    ServerNotFoundException,
    NoAccessToServerException,
    InvalidObjectIdException
)
from app.utils.auth import get_current_user
from app.db.mongo import get_database
from bson import ObjectId

router = APIRouter(prefix="/api/servers", tags=["members"])


@router.get("/{server_id}/members", response_model=List[UserResponse])
async def get_server_members(
    server_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Get all members in a server"""
    db = get_database()
    
    try:
        server_object_id = ObjectId(server_id)
    except:
        raise InvalidObjectIdException("server")
    
    # Get server
    server = await db.servers.find_one({"_id": server_object_id})
    if not server:
        raise ServerNotFoundException()
    
    # Check if user has access to this server
    if current_user.id not in server["members"] and current_user.id != server["owner_id"]:
        raise NoAccessToServerException()
    
    # Get all member details
    members = []
    for member_id in server["members"]:
        member = await db.users.find_one({"_id": ObjectId(member_id)})
        if member:
            members.append(UserResponse(
                id=str(member["_id"]),
                username=member["username"],
                email=member["email"],
                avatar_url=member.get("avatar_url"),
                banner_url=member.get("banner_url"),
                bio=member.get("bio"),
                pronouns=member.get("pronouns"),
                tags=member.get("tags", []),
                theme_colors=member.get("theme_colors", ["#5865F2", "#EB459E"]),
                status=member.get("status", "offline"),
                last_seen=member.get("last_seen"),
                created_at=member["created_at"]
            ))
    
    # Add owner if not already in members
    if server["owner_id"] not in server["members"]:
        owner = await db.users.find_one({"_id": server["owner_id"]})
        if owner:
            members.append(UserResponse(
                id=str(owner["_id"]),
                username=owner["username"],
                email=owner["email"],
                avatar_url=owner.get("avatar_url"),
                banner_url=owner.get("banner_url"),
                bio=owner.get("bio"),
                pronouns=owner.get("pronouns"),
                tags=owner.get("tags", []),
                theme_colors=owner.get("theme_colors", ["#5865F2", "#EB459E"]),
                status=owner.get("status", "offline"),
                last_seen=owner.get("last_seen"),
                created_at=owner["created_at"]
            ))
    
    return members

