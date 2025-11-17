from fastapi import APIRouter, Depends, HTTPException
from typing import List
from datetime import datetime, timedelta
from app.models.invite import InviteCreate, InviteResponse, generate_invite_code
from app.models.server import ServerResponse
from app.models.user import UserInDB
from app.core.exceptions import (
    ServerNotFoundException,
    NoAccessToServerException,
    InvalidObjectIdException
)
from app.utils.auth import get_current_user
from app.db.mongo import get_database
from bson import ObjectId

router = APIRouter(prefix="/api", tags=["invites"])


@router.post("/servers/{server_id}/invites", response_model=InviteResponse)
async def create_invite(
    server_id: str,
    invite_data: InviteCreate,
    current_user: UserInDB = Depends(get_current_user)
):
    """Create an invite link for a server"""
    db = get_database()
    
    try:
        server_object_id = ObjectId(server_id)
    except:
        raise InvalidObjectIdException("server")
    
    # Check server access
    server = await db.servers.find_one({"_id": server_object_id})
    if not server:
        raise ServerNotFoundException()
    
    if current_user.id not in server["members"] and current_user.id != server["owner_id"]:
        raise NoAccessToServerException()
    
    # Generate unique invite code
    invite_code = generate_invite_code()
    while await db.invites.find_one({"code": invite_code}):
        invite_code = generate_invite_code()
    
    # Create invite document
    invite_dict = {
        "code": invite_code,
        "server_id": server_object_id,
        "inviter_id": current_user.id,
        "max_uses": invite_data.max_uses,
        "expires_at": invite_data.expires_at,
        "uses": 0,
        "created_at": datetime.utcnow()
    }
    
    result = await db.invites.insert_one(invite_dict)
    invite_dict["id"] = str(result.inserted_id)
    invite_dict["server_id"] = str(invite_dict["server_id"])
    invite_dict["inviter_id"] = str(invite_dict["inviter_id"])
    
    return InviteResponse(**invite_dict)


@router.get("/servers/{server_id}/invites", response_model=List[InviteResponse])
async def get_server_invites(
    server_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Get all invites for a server"""
    db = get_database()
    
    try:
        server_object_id = ObjectId(server_id)
    except:
        raise InvalidObjectIdException("server")
    
    # Check server access
    server = await db.servers.find_one({"_id": server_object_id})
    if not server:
        raise ServerNotFoundException()
    
    if current_user.id not in server["members"] and current_user.id != server["owner_id"]:
        raise NoAccessToServerException()
    
    # Get all active invites
    invites_cursor = db.invites.find({"server_id": server_object_id})
    
    invites = []
    async for invite in invites_cursor:
        # Skip expired invites
        if invite.get("expires_at") and invite["expires_at"] < datetime.utcnow():
            continue
        
        # Skip invites that reached max uses
        if invite.get("max_uses") and invite["uses"] >= invite["max_uses"]:
            continue
        
        invite["id"] = str(invite["_id"])
        invite["server_id"] = str(invite["server_id"])
        invite["inviter_id"] = str(invite["inviter_id"])
        invites.append(InviteResponse(**invite))
    
    return invites


@router.post("/invites/{invite_code}/accept", response_model=ServerResponse)
async def accept_invite(
    invite_code: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Accept an invite and join a server"""
    db = get_database()
    
    # Find invite
    invite = await db.invites.find_one({"code": invite_code})
    if not invite:
        raise HTTPException(status_code=404, detail="Invite not found or expired")
    
    # Check if invite is expired
    if invite.get("expires_at") and invite["expires_at"] < datetime.utcnow():
        raise HTTPException(status_code=410, detail="Invite has expired")
    
    # Check if invite reached max uses
    if invite.get("max_uses") and invite["uses"] >= invite["max_uses"]:
        raise HTTPException(status_code=410, detail="Invite has reached maximum uses")
    
    # Get server
    server = await db.servers.find_one({"_id": invite["server_id"]})
    if not server:
        raise ServerNotFoundException()
    
    # Check if user is already a member
    if current_user.id in server["members"]:
        # Return server info even if already a member
        server["id"] = str(server["_id"])
        server["owner_id"] = str(server["owner_id"])
        server["members"] = [str(member_id) for member_id in server["members"]]
        return ServerResponse(**server)
    
    # Add user to server members
    await db.servers.update_one(
        {"_id": invite["server_id"]},
        {"$addToSet": {"members": current_user.id}}
    )
    
    # Increment invite uses
    await db.invites.update_one(
        {"_id": invite["_id"]},
        {"$inc": {"uses": 1}}
    )
    
    # Return updated server
    server["members"].append(current_user.id)
    server["id"] = str(server["_id"])
    server["owner_id"] = str(server["owner_id"])
    server["members"] = [str(member_id) for member_id in server["members"]]
    
    return ServerResponse(**server)


@router.delete("/invites/{invite_code}")
async def delete_invite(
    invite_code: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Delete an invite"""
    db = get_database()
    
    # Find invite
    invite = await db.invites.find_one({"code": invite_code})
    if not invite:
        raise HTTPException(status_code=404, detail="Invite not found")
    
    # Check if user has permission (server owner or invite creator)
    server = await db.servers.find_one({"_id": invite["server_id"]})
    if not server:
        raise ServerNotFoundException()
    
    if current_user.id != server["owner_id"] and current_user.id != invite["inviter_id"]:
        raise HTTPException(status_code=403, detail="Insufficient permissions")
    
    # Delete invite
    await db.invites.delete_one({"code": invite_code})
    
    return {"message": "Invite deleted successfully"}

