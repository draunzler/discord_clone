from fastapi import APIRouter, Depends, HTTPException
from typing import List
from datetime import datetime
from app.models.friend import (
    FriendRequestCreate,
    FriendRequestResponse,
    FriendRequestStatus,
    FriendResponse
)
from app.models.user import UserInDB
from app.utils.auth import get_current_user
from app.db.mongo import get_database
from bson import ObjectId

router = APIRouter(prefix="/api/friends", tags=["friends"])


@router.post("/requests", response_model=FriendRequestResponse)
async def send_friend_request(
    request_data: FriendRequestCreate,
    current_user: UserInDB = Depends(get_current_user)
):
    """Send a friend request to another user"""
    db = get_database()
    
    # Find recipient by username
    recipient = await db.users.find_one({"username": request_data.recipient_username})
    if not recipient:
        raise HTTPException(status_code=404, detail="User not found")
    
    recipient_id = str(recipient["_id"])
    
    # Check if trying to add self
    if recipient_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot send friend request to yourself")
    
    # Check if already friends
    existing_friendship = await db.friendships.find_one({
        "$or": [
            {"user1_id": current_user.id, "user2_id": recipient_id},
            {"user1_id": recipient_id, "user2_id": current_user.id}
        ]
    })
    if existing_friendship:
        raise HTTPException(status_code=400, detail="Already friends with this user")
    
    # Check if friend request already exists
    existing_request = await db.friend_requests.find_one({
        "$or": [
            {"sender_id": current_user.id, "recipient_id": recipient_id, "status": FriendRequestStatus.PENDING},
            {"sender_id": recipient_id, "recipient_id": current_user.id, "status": FriendRequestStatus.PENDING}
        ]
    })
    if existing_request:
        if existing_request["sender_id"] == current_user.id:
            raise HTTPException(status_code=400, detail="Friend request already sent")
        else:
            raise HTTPException(status_code=400, detail="This user has already sent you a friend request")
    
    # Create friend request
    friend_request = {
        "sender_id": current_user.id,
        "recipient_id": recipient_id,
        "status": FriendRequestStatus.PENDING,
        "created_at": datetime.utcnow()
    }
    
    result = await db.friend_requests.insert_one(friend_request)
    
    return FriendRequestResponse(
        id=str(result.inserted_id),
        sender_id=current_user.id,
        sender_username=current_user.username,
        sender_avatar_url=current_user.avatar_url,
        recipient_id=recipient_id,
        recipient_username=recipient["username"],
        recipient_avatar_url=recipient.get("avatar_url"),
        status=FriendRequestStatus.PENDING,
        created_at=friend_request["created_at"]
    )


@router.get("/requests/pending", response_model=List[FriendRequestResponse])
async def get_pending_friend_requests(
    current_user: UserInDB = Depends(get_current_user)
):
    """Get all pending friend requests (sent and received)"""
    db = get_database()
    
    # Get all pending requests where user is sender or recipient
    requests_cursor = db.friend_requests.find({
        "$or": [
            {"sender_id": current_user.id, "status": FriendRequestStatus.PENDING},
            {"recipient_id": current_user.id, "status": FriendRequestStatus.PENDING}
        ]
    })
    
    requests = []
    async for request in requests_cursor:
        # Get sender and recipient info
        sender = await db.users.find_one({"_id": ObjectId(request["sender_id"])})
        recipient = await db.users.find_one({"_id": ObjectId(request["recipient_id"])})
        
        if sender and recipient:
            requests.append(FriendRequestResponse(
                id=str(request["_id"]),
                sender_id=str(sender["_id"]),
                sender_username=sender["username"],
                sender_avatar_url=sender.get("avatar_url"),
                recipient_id=str(recipient["_id"]),
                recipient_username=recipient["username"],
                recipient_avatar_url=recipient.get("avatar_url"),
                status=request["status"],
                created_at=request["created_at"]
            ))
    
    return requests


@router.post("/requests/{request_id}/accept", response_model=FriendResponse)
async def accept_friend_request(
    request_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Accept a friend request"""
    db = get_database()
    
    try:
        request_object_id = ObjectId(request_id)
    except:
        raise HTTPException(status_code=400, detail="Invalid request ID")
    
    # Find the request
    friend_request = await db.friend_requests.find_one({"_id": request_object_id})
    if not friend_request:
        raise HTTPException(status_code=404, detail="Friend request not found")
    
    # Check if current user is the recipient
    if friend_request["recipient_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="You can only accept requests sent to you")
    
    # Check if already accepted or declined
    if friend_request["status"] != FriendRequestStatus.PENDING:
        raise HTTPException(status_code=400, detail="Friend request already processed")
    
    # Update request status
    await db.friend_requests.update_one(
        {"_id": request_object_id},
        {"$set": {"status": FriendRequestStatus.ACCEPTED}}
    )
    
    # Create friendship
    friendship = {
        "user1_id": friend_request["sender_id"],
        "user2_id": friend_request["recipient_id"],
        "created_at": datetime.utcnow()
    }
    await db.friendships.insert_one(friendship)
    
    # Get the new friend's info
    friend = await db.users.find_one({"_id": ObjectId(friend_request["sender_id"])})
    
    return FriendResponse(
        id=str(friend["_id"]),
        username=friend["username"],
        email=friend["email"],
        avatar_url=friend.get("avatar_url"),
        status=friend.get("status", "offline"),
        last_seen=friend.get("last_seen")
    )


@router.post("/requests/{request_id}/decline")
async def decline_friend_request(
    request_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Decline a friend request"""
    db = get_database()
    
    try:
        request_object_id = ObjectId(request_id)
    except:
        raise HTTPException(status_code=400, detail="Invalid request ID")
    
    # Find the request
    friend_request = await db.friend_requests.find_one({"_id": request_object_id})
    if not friend_request:
        raise HTTPException(status_code=404, detail="Friend request not found")
    
    # Check if current user is the recipient
    if friend_request["recipient_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="You can only decline requests sent to you")
    
    # Update request status
    await db.friend_requests.update_one(
        {"_id": request_object_id},
        {"$set": {"status": FriendRequestStatus.DECLINED}}
    )
    
    return {"message": "Friend request declined"}


@router.delete("/requests/{request_id}")
async def cancel_friend_request(
    request_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Cancel a sent friend request"""
    db = get_database()
    
    try:
        request_object_id = ObjectId(request_id)
    except:
        raise HTTPException(status_code=400, detail="Invalid request ID")
    
    # Find the request
    friend_request = await db.friend_requests.find_one({"_id": request_object_id})
    if not friend_request:
        raise HTTPException(status_code=404, detail="Friend request not found")
    
    # Check if current user is the sender
    if friend_request["sender_id"] != current_user.id:
        raise HTTPException(status_code=403, detail="You can only cancel requests you sent")
    
    # Delete the request
    await db.friend_requests.delete_one({"_id": request_object_id})
    
    return {"message": "Friend request cancelled"}


@router.get("", response_model=List[FriendResponse])
async def get_friends(
    current_user: UserInDB = Depends(get_current_user)
):
    """Get all friends of the current user"""
    db = get_database()
    
    # Find all friendships
    friendships_cursor = db.friendships.find({
        "$or": [
            {"user1_id": current_user.id},
            {"user2_id": current_user.id}
        ]
    })
    
    friends = []
    async for friendship in friendships_cursor:
        # Determine which user is the friend
        friend_id = friendship["user2_id"] if friendship["user1_id"] == current_user.id else friendship["user1_id"]
        
        # Get friend info
        friend = await db.users.find_one({"_id": ObjectId(friend_id)})
        if friend:
            friends.append(FriendResponse(
                id=str(friend["_id"]),
                username=friend["username"],
                email=friend["email"],
                avatar_url=friend.get("avatar_url"),
                status=friend.get("status", "offline"),
                last_seen=friend.get("last_seen")
            ))
    
    return friends


@router.delete("/{friend_id}")
async def remove_friend(
    friend_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Remove a friend"""
    db = get_database()
    
    # Find and delete the friendship
    result = await db.friendships.delete_one({
        "$or": [
            {"user1_id": current_user.id, "user2_id": friend_id},
            {"user1_id": friend_id, "user2_id": current_user.id}
        ]
    })
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Friendship not found")
    
    return {"message": "Friend removed"}

