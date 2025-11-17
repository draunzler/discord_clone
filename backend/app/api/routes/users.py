from fastapi import APIRouter, Depends
from datetime import datetime
from app.models.user import UserInDB, UserResponse
from app.utils.auth import get_current_user
from app.db.mongo import get_database
from pydantic import BaseModel
from typing import Optional

router = APIRouter(prefix="/api/users", tags=["users"])


class UpdateUserProfile(BaseModel):
    username: Optional[str] = None
    email: Optional[str] = None
    avatar_url: Optional[str] = None
    banner_url: Optional[str] = None
    bio: Optional[str] = None
    pronouns: Optional[str] = None
    tags: Optional[list[str]] = None
    theme_colors: Optional[list[str]] = None


@router.get("/me", response_model=UserResponse)
async def get_current_user_profile(
    current_user: UserInDB = Depends(get_current_user)
):
    """Get current user profile"""
    return UserResponse(
        id=str(current_user.id),
        username=current_user.username,
        email=current_user.email,
        avatar_url=current_user.avatar_url,
        banner_url=current_user.banner_url,
        bio=current_user.bio,
        pronouns=current_user.pronouns,
        tags=current_user.tags or [],
        theme_colors=current_user.theme_colors,
        status=current_user.status,
        created_at=current_user.created_at,
        last_seen=current_user.last_seen,
    )


@router.patch("/me", response_model=UserResponse)
async def update_user_profile(
    profile_update: UpdateUserProfile,
    current_user: UserInDB = Depends(get_current_user)
):
    """Update current user profile"""
    db = get_database()
    
    # Build update data
    update_data = {}
    if profile_update.username is not None:
        update_data["username"] = profile_update.username
    if profile_update.email is not None:
        update_data["email"] = profile_update.email
    if profile_update.avatar_url is not None:
        update_data["avatar_url"] = profile_update.avatar_url
    if profile_update.banner_url is not None:
        update_data["banner_url"] = profile_update.banner_url
    if profile_update.bio is not None:
        update_data["bio"] = profile_update.bio
    if profile_update.pronouns is not None:
        update_data["pronouns"] = profile_update.pronouns
    if profile_update.tags is not None:
        update_data["tags"] = profile_update.tags
    if profile_update.theme_colors is not None:
        update_data["theme_colors"] = profile_update.theme_colors
    
    if not update_data:
        # No updates to perform
        return UserResponse(
            id=str(current_user.id),
            username=current_user.username,
            email=current_user.email,
            avatar_url=current_user.avatar_url,
            banner_url=current_user.banner_url,
            bio=current_user.bio,
            pronouns=current_user.pronouns,
            tags=current_user.tags or [],
            status=current_user.status,
            created_at=current_user.created_at,
            last_seen=current_user.last_seen,
        )
    
    # Update user in database
    result = await db.users.update_one(
        {"_id": current_user.id},
        {"$set": update_data}
    )
    
    if result.modified_count == 0:
        # Nothing was updated, but that's okay
        pass
    
    # Fetch updated user
    updated_user = await db.users.find_one({"_id": current_user.id})
    
    return UserResponse(
        id=str(updated_user["_id"]),
        username=updated_user["username"],
        email=updated_user["email"],
        avatar_url=updated_user.get("avatar_url"),
        banner_url=updated_user.get("banner_url"),
        bio=updated_user.get("bio"),
        pronouns=updated_user.get("pronouns"),
        tags=updated_user.get("tags", []),
        theme_colors=updated_user.get("theme_colors", ["#5865F2", "#EB459E"]),
        status=updated_user.get("status", "offline"),
        created_at=updated_user["created_at"],
        last_seen=updated_user.get("last_seen"),
    )

