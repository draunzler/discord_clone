from fastapi import APIRouter, Depends, HTTPException
from typing import List
from datetime import datetime
from app.models.role import RoleCreate, RoleUpdate, RoleResponse, RolePermissions
from app.models.user import UserInDB
from app.core.exceptions import (
    ServerNotFoundException,
    NoAccessToServerException,
    InvalidObjectIdException
)
from app.utils.auth import get_current_user
from app.db.mongo import get_database
from bson import ObjectId
from app.api.routes.ws import broadcast_server_event

router = APIRouter(prefix="/api/servers/{server_id}/roles", tags=["roles"])


async def check_role_permissions(server_id: str, user: UserInDB, permission_needed: str = "manage_roles"):
    """Check if user has permission to manage roles"""
    db = get_database()
    
    try:
        server_object_id = ObjectId(server_id)
    except:
        raise InvalidObjectIdException("server")
    
    server = await db.servers.find_one({"_id": server_object_id})
    if not server:
        raise ServerNotFoundException()
    
    # Owner has all permissions
    if server["owner_id"] == user.id:
        return server
    
    # Check user's roles for permissions
    user_id_str = str(user.id)
    if user_id_str not in server.get("member_roles", {}):
        raise NoAccessToServerException()
    
    user_role_ids = server["member_roles"].get(user_id_str, [])
    
    # Get user's roles and check permissions
    for role_id_str in user_role_ids:
        role = await db.roles.find_one({"_id": ObjectId(role_id_str)})
        if role:
            permissions = role.get("permissions", {})
            if permissions.get("administrator") or permissions.get(permission_needed):
                return server
    
    raise HTTPException(status_code=403, detail="Insufficient permissions")


@router.get("/", response_model=List[RoleResponse])
async def get_server_roles(
    server_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Get all roles for a server"""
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
    
    # Get all roles for this server
    roles_cursor = db.roles.find({"server_id": server_object_id}).sort("position", -1)
    
    roles = []
    async for role in roles_cursor:
        role["id"] = str(role["_id"])
        role["server_id"] = str(role["server_id"])
        roles.append(RoleResponse(**role))
    
    return roles


@router.post("/", response_model=RoleResponse)
async def create_role(
    server_id: str,
    role_data: RoleCreate,
    current_user: UserInDB = Depends(get_current_user)
):
    """Create a new role in a server"""
    db = get_database()
    
    # Check permissions
    await check_role_permissions(server_id, current_user)
    
    server_object_id = ObjectId(server_id)
    
    # Create role document
    role_dict = {
        "name": role_data.name,
        "color": role_data.color,
        "permissions": role_data.permissions.model_dump(),
        "position": role_data.position,
        "mentionable": role_data.mentionable,
        "server_id": server_object_id,
        "created_at": datetime.utcnow()
    }
    
    result = await db.roles.insert_one(role_dict)
    role_dict["id"] = str(result.inserted_id)
    role_dict["server_id"] = str(role_dict["server_id"])
    
    # Broadcast role creation
    await broadcast_server_event(
        server_id,
        "role_created",
        {
            "role": {
                "id": role_dict["id"],
                "name": role_dict["name"],
                "color": role_dict["color"],
                "position": role_dict["position"]
            }
        }
    )
    
    return RoleResponse(**role_dict)


@router.patch("/{role_id}", response_model=RoleResponse)
async def update_role(
    server_id: str,
    role_id: str,
    role_data: RoleUpdate,
    current_user: UserInDB = Depends(get_current_user)
):
    """Update a role"""
    db = get_database()
    
    # Check permissions
    await check_role_permissions(server_id, current_user)
    
    try:
        role_object_id = ObjectId(role_id)
    except:
        raise InvalidObjectIdException("role")
    
    # Get existing role
    role = await db.roles.find_one({"_id": role_object_id})
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    
    # Update only provided fields
    update_data = {}
    if role_data.name is not None:
        update_data["name"] = role_data.name
    if role_data.color is not None:
        update_data["color"] = role_data.color
    if role_data.permissions is not None:
        update_data["permissions"] = role_data.permissions.model_dump()
    if role_data.position is not None:
        update_data["position"] = role_data.position
    if role_data.mentionable is not None:
        update_data["mentionable"] = role_data.mentionable
    
    if update_data:
        await db.roles.update_one({"_id": role_object_id}, {"$set": update_data})
        role.update(update_data)
    
    role["id"] = str(role["_id"])
    role["server_id"] = str(role["server_id"])
    
    # Broadcast role update
    await broadcast_server_event(
        server_id,
        "role_updated",
        {
            "role": {
                "id": role["id"],
                "name": role["name"],
                "color": role["color"],
                "position": role["position"]
            }
        }
    )
    
    return RoleResponse(**role)


@router.delete("/{role_id}")
async def delete_role(
    server_id: str,
    role_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Delete a role"""
    db = get_database()
    
    # Check permissions
    await check_role_permissions(server_id, current_user)
    
    try:
        role_object_id = ObjectId(role_id)
        server_object_id = ObjectId(server_id)
    except:
        raise InvalidObjectIdException("role or server")
    
    # Delete the role
    result = await db.roles.delete_one({"_id": role_object_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Role not found")
    
    # Remove role from all members
    await db.servers.update_one(
        {"_id": server_object_id},
        {"$pull": {f"member_roles.$[]": role_id}}
    )
    
    # Broadcast role deletion
    await broadcast_server_event(
        server_id,
        "role_deleted",
        {
            "role_id": role_id
        }
    )
    
    return {"message": "Role deleted successfully"}


@router.post("/{role_id}/members/{user_id}")
async def assign_role_to_member(
    server_id: str,
    role_id: str,
    user_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Assign a role to a server member"""
    db = get_database()
    
    # Check permissions
    await check_role_permissions(server_id, current_user)
    
    try:
        server_object_id = ObjectId(server_id)
        role_object_id = ObjectId(role_id)
    except:
        raise InvalidObjectIdException("server or role")
    
    # Verify role exists
    role = await db.roles.find_one({"_id": role_object_id, "server_id": server_object_id})
    if not role:
        raise HTTPException(status_code=404, detail="Role not found")
    
    # Add role to member
    result = await db.servers.update_one(
        {"_id": server_object_id},
        {"$addToSet": {f"member_roles.{user_id}": role_id}}
    )
    
    # Broadcast role assignment
    await broadcast_server_event(
        server_id,
        "role_assigned",
        {
            "user_id": user_id,
            "role_id": role_id
        }
    )
    
    return {"message": "Role assigned successfully"}


@router.delete("/{role_id}/members/{user_id}")
async def remove_role_from_member(
    server_id: str,
    role_id: str,
    user_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Remove a role from a server member"""
    db = get_database()
    
    # Check permissions
    await check_role_permissions(server_id, current_user)
    
    try:
        server_object_id = ObjectId(server_id)
    except:
        raise InvalidObjectIdException("server")
    
    # Remove role from member
    await db.servers.update_one(
        {"_id": server_object_id},
        {"$pull": {f"member_roles.{user_id}": role_id}}
    )
    
    # Broadcast role removal
    await broadcast_server_event(
        server_id,
        "role_removed",
        {
            "user_id": user_id,
            "role_id": role_id
        }
    )
    
    return {"message": "Role removed successfully"}

