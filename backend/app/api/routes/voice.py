from fastapi import APIRouter, Depends, WebSocket, WebSocketDisconnect
from typing import Dict, List, Set
from app.models.user import UserInDB
from app.utils.auth import get_current_user
from app.db.mongo import get_database
from bson import ObjectId
from app.core.exceptions import ChannelNotFoundException
import json

router = APIRouter(prefix="/api/voice", tags=["voice"])

# Track voice channel participants
# Format: {channel_id: {user_id: {"username": str, "audio": bool, "video": bool, "screen": bool}}}
voice_participants: Dict[str, Dict[str, dict]] = {}

# Track WebSocket connections for signaling
# Format: {channel_id: {user_id: WebSocket}}
voice_connections: Dict[str, Dict[str, WebSocket]] = {}


async def check_channel_access(channel_id: str, user: UserInDB):
    """Check if channel exists (access control removed for voice channels)"""
    db = get_database()
    
    try:
        channel_object_id = ObjectId(channel_id)
    except:
        raise ChannelNotFoundException()
    
    channel = await db.channels.find_one({"_id": channel_object_id})
    if not channel:
        raise ChannelNotFoundException()
    
    # No access control - allow any authenticated user to join voice channels
    return channel


@router.get("/channels/{channel_id}/participants")
async def get_voice_participants(
    channel_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Get all participants in a voice channel"""
    await check_channel_access(channel_id, current_user)
    
    participants = voice_participants.get(channel_id, {})
    return {
        "channel_id": channel_id,
        "participants": [
            {
                "user_id": user_id,
                "username": data["username"],
                "avatar_url": data.get("avatar_url"),
                "audio_enabled": data["audio"],
                "video_enabled": data["video"],
                "screen_sharing": data["screen"]
            }
            for user_id, data in participants.items()
        ]
    }


@router.post("/channels/{channel_id}/join")
async def join_voice_channel(
    channel_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Join a voice channel"""
    await check_channel_access(channel_id, current_user)
    
    # Convert user ID to string to avoid serialization issues
    user_id = str(current_user.id)
    
    # Add user to participants
    if channel_id not in voice_participants:
        voice_participants[channel_id] = {}
    
    voice_participants[channel_id][user_id] = {
        "username": current_user.username,
        "avatar_url": current_user.avatar_url,
        "audio": True,
        "video": False,
        "screen": False
    }
    
    # Notify other participants
    await broadcast_to_channel(channel_id, {
        "type": "user_joined",
        "user_id": user_id,
        "username": current_user.username,
        "avatar_url": current_user.avatar_url
    }, exclude_user=user_id)
    
    return {
        "success": True,
        "channel_id": channel_id,
        "participants": voice_participants[channel_id]
    }


@router.post("/channels/{channel_id}/leave")
async def leave_voice_channel(
    channel_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Leave a voice channel"""
    await check_channel_access(channel_id, current_user)
    
    # Convert user ID to string
    user_id = str(current_user.id)
    
    # Remove user from participants
    if channel_id in voice_participants and user_id in voice_participants[channel_id]:
        del voice_participants[channel_id][user_id]
        
        # Clean up empty channels
        if not voice_participants[channel_id]:
            del voice_participants[channel_id]
    
    # Remove WebSocket connection
    if channel_id in voice_connections and user_id in voice_connections[channel_id]:
        del voice_connections[channel_id][user_id]
        if not voice_connections[channel_id]:
            del voice_connections[channel_id]
    
    # Notify other participants
    await broadcast_to_channel(channel_id, {
        "type": "user_left",
        "user_id": user_id
    }, exclude_user=user_id)
    
    return {"success": True}


@router.post("/channels/{channel_id}/toggle-audio")
async def toggle_audio(
    channel_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Toggle audio on/off"""
    await check_channel_access(channel_id, current_user)
    
    # Convert user ID to string
    user_id = str(current_user.id)
    
    if channel_id in voice_participants and user_id in voice_participants[channel_id]:
        current_audio = voice_participants[channel_id][user_id]["audio"]
        voice_participants[channel_id][user_id]["audio"] = not current_audio
        
        # Notify other participants
        await broadcast_to_channel(channel_id, {
            "type": "audio_toggled",
            "user_id": user_id,
            "audio_enabled": not current_audio
        }, exclude_user=user_id)
        
        return {"success": True, "audio_enabled": not current_audio}
    
    return {"success": False}


@router.post("/channels/{channel_id}/toggle-video")
async def toggle_video(
    channel_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Toggle video on/off"""
    await check_channel_access(channel_id, current_user)
    
    # Convert user ID to string
    user_id = str(current_user.id)
    
    if channel_id in voice_participants and user_id in voice_participants[channel_id]:
        current_video = voice_participants[channel_id][user_id]["video"]
        voice_participants[channel_id][user_id]["video"] = not current_video
        
        # Notify other participants
        await broadcast_to_channel(channel_id, {
            "type": "video_toggled",
            "user_id": user_id,
            "video_enabled": not current_video
        }, exclude_user=user_id)
        
        return {"success": True, "video_enabled": not current_video}
    
    return {"success": False}


@router.post("/channels/{channel_id}/toggle-screen")
async def toggle_screen_share(
    channel_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Toggle screen sharing on/off"""
    await check_channel_access(channel_id, current_user)
    
    # Convert user ID to string
    user_id = str(current_user.id)
    
    if channel_id in voice_participants and user_id in voice_participants[channel_id]:
        current_screen = voice_participants[channel_id][user_id]["screen"]
        voice_participants[channel_id][user_id]["screen"] = not current_screen
        
        # Notify other participants
        await broadcast_to_channel(channel_id, {
            "type": "screen_toggled",
            "user_id": user_id,
            "screen_sharing": not current_screen
        }, exclude_user=user_id)
        
        return {"success": True, "screen_sharing": not current_screen}
    
    return {"success": False}


@router.websocket("/channels/{channel_id}/signal")
async def voice_signaling(websocket: WebSocket, channel_id: str):
    """WebSocket endpoint for WebRTC signaling"""
    await websocket.accept()
    
    user_id = None
    
    try:
        # First message should contain authentication token
        auth_message = await websocket.receive_text()
        auth_data = json.loads(auth_message)
        
        # Here you would validate the token and get user_id
        # For now, we'll use the provided user_id from the message
        user_id = auth_data.get("user_id")
        
        if not user_id:
            await websocket.close(code=1008, reason="Authentication required")
            return
        
        # Add connection
        if channel_id not in voice_connections:
            voice_connections[channel_id] = {}
        voice_connections[channel_id][user_id] = websocket
        
        # Handle signaling messages
        while True:
            data = await websocket.receive_text()
            message = json.loads(data)
            
            message_type = message.get("type")
            target_user = message.get("target_user_id")
            
            if message_type == "offer" and target_user:
                # Forward offer to target user
                await send_to_user(channel_id, target_user, {
                    "type": "offer",
                    "from_user_id": user_id,
                    "offer": message.get("offer")
                })
            
            elif message_type == "answer" and target_user:
                # Forward answer to target user
                await send_to_user(channel_id, target_user, {
                    "type": "answer",
                    "from_user_id": user_id,
                    "answer": message.get("answer")
                })
            
            elif message_type == "ice_candidate" and target_user:
                # Forward ICE candidate to target user
                await send_to_user(channel_id, target_user, {
                    "type": "ice_candidate",
                    "from_user_id": user_id,
                    "candidate": message.get("candidate")
                })
    
    except WebSocketDisconnect:
        pass
    except Exception as e:
        print(f"Voice signaling error: {e}")
    finally:
        # Clean up on disconnect
        if user_id and channel_id in voice_connections:
            if user_id in voice_connections[channel_id]:
                del voice_connections[channel_id][user_id]
            if not voice_connections[channel_id]:
                del voice_connections[channel_id]


async def send_to_user(channel_id: str, user_id: str, message: dict):
    """Send a message to a specific user in a channel"""
    if channel_id in voice_connections and user_id in voice_connections[channel_id]:
        try:
            await voice_connections[channel_id][user_id].send_text(json.dumps(message))
        except:
            pass


async def broadcast_to_channel(channel_id: str, message: dict, exclude_user: str = None):
    """Broadcast a message to all users in a channel"""
    if channel_id in voice_connections:
        for user_id, ws in voice_connections[channel_id].items():
            if user_id != exclude_user:
                try:
                    await ws.send_text(json.dumps(message))
                except:
                    pass

