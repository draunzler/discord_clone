from fastapi import APIRouter, Depends, HTTPException, Query, Body, WebSocket, WebSocketDisconnect
from fastapi.responses import RedirectResponse
from typing import Optional, List, Dict
from pydantic import BaseModel
import httpx
from datetime import datetime, timedelta
import os
from urllib.parse import urlencode
import asyncio
import json
from app.models.user import UserInDB
from app.utils.auth import get_current_user
from app.db.mongo import get_database
from bson import ObjectId

router = APIRouter(prefix="/api/spotify", tags=["spotify"])

# WebSocket connections: user_id -> WebSocket
spotify_connections: Dict[str, WebSocket] = {}
# Last known playback state for each user: user_id -> state
last_playback_state: Dict[str, dict] = {}


class PlayRequest(BaseModel):
    device_id: Optional[str] = None
    context_uri: Optional[str] = None
    uris: Optional[List[str]] = None

# Spotify OAuth Configuration
SPOTIFY_CLIENT_ID = os.getenv("SPOTIFY_CLIENT_ID")
SPOTIFY_CLIENT_SECRET = os.getenv("SPOTIFY_CLIENT_SECRET")
SPOTIFY_REDIRECT_URI = os.getenv("SPOTIFY_REDIRECT_URI", "http://localhost:8000/api/spotify/callback")
SPOTIFY_SCOPES = " ".join([
    "user-read-playback-state",
    "user-modify-playback-state",
    "user-read-currently-playing",
    "user-library-read",
    "user-library-modify",
    "playlist-read-private",
    "playlist-read-collaborative",
    "playlist-modify-public",
    "playlist-modify-private",
    "user-top-read",
    "user-read-recently-played"
])

SPOTIFY_AUTH_URL = "https://accounts.spotify.com/authorize"
SPOTIFY_TOKEN_URL = "https://accounts.spotify.com/api/token"
SPOTIFY_API_BASE = "https://api.spotify.com/v1"


@router.get("/login")
async def spotify_login(
    current_user: UserInDB = Depends(get_current_user)
):
    """Initiate Spotify OAuth flow"""
    if not SPOTIFY_CLIENT_ID or not SPOTIFY_CLIENT_SECRET:
        raise HTTPException(status_code=500, detail="Spotify credentials not configured")
    
    params = {
        "client_id": SPOTIFY_CLIENT_ID,
        "response_type": "code",
        "redirect_uri": SPOTIFY_REDIRECT_URI,
        "scope": SPOTIFY_SCOPES,
        "state": str(current_user.id),  # Use user ID as state for security
        "show_dialog": "false"
    }
    
    auth_url = f"{SPOTIFY_AUTH_URL}?{urlencode(params)}"
    return {"auth_url": auth_url}


@router.get("/callback")
async def spotify_callback(
    code: str = Query(...),
    state: str = Query(...),
    error: Optional[str] = Query(None)
):
    """Handle Spotify OAuth callback"""
    if error:
        raise HTTPException(status_code=400, detail=f"Spotify authorization failed: {error}")
    
    if not SPOTIFY_CLIENT_ID or not SPOTIFY_CLIENT_SECRET:
        raise HTTPException(status_code=500, detail="Spotify credentials not configured")
    
    # Exchange code for tokens
    async with httpx.AsyncClient() as client:
        response = await client.post(
            SPOTIFY_TOKEN_URL,
            data={
                "grant_type": "authorization_code",
                "code": code,
                "redirect_uri": SPOTIFY_REDIRECT_URI,
                "client_id": SPOTIFY_CLIENT_ID,
                "client_secret": SPOTIFY_CLIENT_SECRET
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"}
        )
        
        if response.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to exchange authorization code")
        
        tokens = response.json()
    
    # Update user with Spotify tokens
    db = get_database()
    expires_at = datetime.utcnow() + timedelta(seconds=tokens["expires_in"])
    
    await db.users.update_one(
        {"_id": ObjectId(state)},
        {"$set": {
            "spotify_access_token": tokens["access_token"],
            "spotify_refresh_token": tokens["refresh_token"],
            "spotify_token_expires_at": expires_at
        }}
    )
    
    # Redirect back to frontend
    frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000")
    return RedirectResponse(url=f"{frontend_url}?spotify_connected=true")


@router.post("/refresh")
async def refresh_spotify_token(
    current_user: UserInDB = Depends(get_current_user)
):
    """Refresh Spotify access token"""
    if not current_user.spotify_refresh_token:
        raise HTTPException(status_code=400, detail="No Spotify refresh token available")
    
    async with httpx.AsyncClient() as client:
        response = await client.post(
            SPOTIFY_TOKEN_URL,
            data={
                "grant_type": "refresh_token",
                "refresh_token": current_user.spotify_refresh_token,
                "client_id": SPOTIFY_CLIENT_ID,
                "client_secret": SPOTIFY_CLIENT_SECRET
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"}
        )
        
        if response.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to refresh token")
        
        tokens = response.json()
    
    # Update user tokens
    db = get_database()
    expires_at = datetime.utcnow() + timedelta(seconds=tokens["expires_in"])
    
    await db.users.update_one(
        {"_id": current_user.id},
        {"$set": {
            "spotify_access_token": tokens["access_token"],
            "spotify_token_expires_at": expires_at
        }}
    )
    
    return {"success": True}


async def get_valid_spotify_token(current_user: UserInDB) -> str:
    """Get a valid Spotify access token, refreshing if necessary"""
    if not current_user.spotify_access_token:
        raise HTTPException(status_code=401, detail="Spotify not connected")
    
    # Check if token is expired or about to expire (within 5 minutes)
    if current_user.spotify_token_expires_at and \
       current_user.spotify_token_expires_at <= datetime.utcnow() + timedelta(minutes=5):
        # Refresh token
        async with httpx.AsyncClient() as client:
            response = await client.post(
                SPOTIFY_TOKEN_URL,
                data={
                    "grant_type": "refresh_token",
                    "refresh_token": current_user.spotify_refresh_token,
                    "client_id": SPOTIFY_CLIENT_ID,
                    "client_secret": SPOTIFY_CLIENT_SECRET
                },
                headers={"Content-Type": "application/x-www-form-urlencoded"}
            )
            
            if response.status_code == 200:
                tokens = response.json()
                db = get_database()
                expires_at = datetime.utcnow() + timedelta(seconds=tokens["expires_in"])
                
                await db.users.update_one(
                    {"_id": current_user.id},
                    {"$set": {
                        "spotify_access_token": tokens["access_token"],
                        "spotify_token_expires_at": expires_at
                    }}
                )
                return tokens["access_token"]
    
    return current_user.spotify_access_token


@router.get("/status")
async def get_spotify_status(
    current_user: UserInDB = Depends(get_current_user)
):
    """Check if user has connected Spotify"""
    return {
        "connected": bool(current_user.spotify_access_token),
        "expires_at": current_user.spotify_token_expires_at
    }


@router.get("/debug")
async def debug_spotify_connection(
    current_user: UserInDB = Depends(get_current_user)
):
    """Debug endpoint to check Spotify connection and token"""
    if not current_user.spotify_access_token:
        return {"error": "No Spotify token found"}
    
    token = await get_valid_spotify_token(current_user)
    
    # Test token by fetching user profile
    async with httpx.AsyncClient() as client:
        # Get user profile
        profile_response = await client.get(
            f"{SPOTIFY_API_BASE}/me",
            headers={"Authorization": f"Bearer {token}"}
        )
        
        # Get available devices
        devices_response = await client.get(
            f"{SPOTIFY_API_BASE}/me/player/devices",
            headers={"Authorization": f"Bearer {token}"}
        )
        
        return {
            "token_valid": profile_response.status_code == 200,
            "token_expires_at": current_user.spotify_token_expires_at,
            "profile": profile_response.json() if profile_response.status_code == 200 else {"error": profile_response.text},
            "devices": devices_response.json() if devices_response.status_code == 200 else {"error": devices_response.text},
            "has_premium": profile_response.json().get("product") == "premium" if profile_response.status_code == 200 else False
        }


@router.post("/disconnect")
async def disconnect_spotify(
    current_user: UserInDB = Depends(get_current_user)
):
    """Disconnect Spotify account"""
    db = get_database()
    await db.users.update_one(
        {"_id": current_user.id},
        {"$unset": {
            "spotify_access_token": "",
            "spotify_refresh_token": "",
            "spotify_token_expires_at": ""
        }}
    )
    return {"success": True}


@router.get("/current-track")
async def get_current_track(
    current_user: UserInDB = Depends(get_current_user)
):
    """Get currently playing track"""
    token = await get_valid_spotify_token(current_user)
    
    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{SPOTIFY_API_BASE}/me/player/currently-playing",
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code == 204:
            return {"is_playing": False}
        
        if response.status_code != 200:
            raise HTTPException(status_code=response.status_code, detail="Failed to get current track")
        
        return response.json()


@router.get("/player")
async def get_playback_state(
    current_user: UserInDB = Depends(get_current_user)
):
    """Get current playback state"""
    token = await get_valid_spotify_token(current_user)
    
    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{SPOTIFY_API_BASE}/me/player",
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code == 204:
            return {"is_playing": False}
        
        if response.status_code != 200:
            raise HTTPException(status_code=response.status_code, detail="Failed to get playback state")
        
        return response.json()


@router.post("/play")
async def play(
    request: PlayRequest = Body(default=PlayRequest()),
    current_user: UserInDB = Depends(get_current_user)
):
    """Start or resume playback"""
    token = await get_valid_spotify_token(current_user)
    
    url = f"{SPOTIFY_API_BASE}/me/player/play"
    if request.device_id:
        url += f"?device_id={request.device_id}"
    
    body = {}
    if request.context_uri:
        body["context_uri"] = request.context_uri
    if request.uris:
        body["uris"] = request.uris
    
    async with httpx.AsyncClient() as client:
        response = await client.put(
            url,
            json=body if body else None,
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code not in [200, 204]:
            # Log detailed error for debugging
            error_detail = f"Spotify API error: {response.status_code}"
            try:
                error_body = response.json()
                error_detail = f"Spotify API error: {response.status_code} - {error_body}"
                print(f"❌ Spotify /play error: {error_body}")
            except:
                error_detail = f"Spotify API error: {response.status_code} - {response.text}"
                print(f"❌ Spotify /play error: {response.text}")
            
            # Check for common issues
            if response.status_code == 403:
                error_message = "Failed to start playback. "
                if "premium" in str(error_detail).lower():
                    error_message += "Spotify Premium is required for playback control."
                elif "device" in str(error_detail).lower():
                    error_message += "No active device found. Please open Spotify on a device."
                else:
                    error_message += "Make sure you have Spotify Premium and an active device."
                raise HTTPException(status_code=403, detail=error_message)
            
            raise HTTPException(status_code=response.status_code, detail=error_detail)
        
        return {"success": True}


@router.post("/pause")
async def pause(
    current_user: UserInDB = Depends(get_current_user)
):
    """Pause playback"""
    token = await get_valid_spotify_token(current_user)
    
    async with httpx.AsyncClient() as client:
        response = await client.put(
            f"{SPOTIFY_API_BASE}/me/player/pause",
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code not in [200, 204]:
            raise HTTPException(status_code=response.status_code, detail="Failed to pause playback")
        
        return {"success": True}


@router.post("/next")
async def next_track(
    current_user: UserInDB = Depends(get_current_user)
):
    """Skip to next track"""
    token = await get_valid_spotify_token(current_user)
    
    async with httpx.AsyncClient() as client:
        response = await client.post(
            f"{SPOTIFY_API_BASE}/me/player/next",
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code not in [200, 204]:
            raise HTTPException(status_code=response.status_code, detail="Failed to skip track")
        
        return {"success": True}


@router.post("/previous")
async def previous_track(
    current_user: UserInDB = Depends(get_current_user)
):
    """Skip to previous track"""
    token = await get_valid_spotify_token(current_user)
    
    async with httpx.AsyncClient() as client:
        response = await client.post(
            f"{SPOTIFY_API_BASE}/me/player/previous",
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code not in [200, 204]:
            raise HTTPException(status_code=response.status_code, detail="Failed to go to previous track")
        
        return {"success": True}


@router.post("/volume")
async def set_volume(
    volume_percent: int = Query(..., ge=0, le=100),
    current_user: UserInDB = Depends(get_current_user)
):
    """Set playback volume"""
    token = await get_valid_spotify_token(current_user)
    
    async with httpx.AsyncClient() as client:
        response = await client.put(
            f"{SPOTIFY_API_BASE}/me/player/volume?volume_percent={volume_percent}",
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code not in [200, 204]:
            raise HTTPException(status_code=response.status_code, detail="Failed to set volume")
        
        return {"success": True}


@router.get("/playlists")
async def get_user_playlists(
    limit: int = Query(20, ge=1, le=50),
    offset: int = Query(0, ge=0),
    current_user: UserInDB = Depends(get_current_user)
):
    """Get user's playlists"""
    token = await get_valid_spotify_token(current_user)
    
    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{SPOTIFY_API_BASE}/me/playlists?limit={limit}&offset={offset}",
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code != 200:
            raise HTTPException(status_code=response.status_code, detail="Failed to get playlists")
        
        return response.json()


@router.get("/search")
async def search(
    q: str = Query(...),
    type: str = Query("track,artist,album", regex="^(track|artist|album|playlist)(,(track|artist|album|playlist))*$"),
    limit: int = Query(20, ge=1, le=50),
    current_user: UserInDB = Depends(get_current_user)
):
    """Search for tracks, artists, albums, or playlists"""
    token = await get_valid_spotify_token(current_user)
    
    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{SPOTIFY_API_BASE}/search?q={q}&type={type}&limit={limit}",
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code != 200:
            raise HTTPException(status_code=response.status_code, detail="Failed to search")
        
        return response.json()


async def poll_spotify_state(user_id: str, user: UserInDB):
    """Poll Spotify API and send updates when state changes"""
    while user_id in spotify_connections:
        try:
            # Get valid token
            token = await get_valid_spotify_token(user)
            
            # Fetch current playback state
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    f"{SPOTIFY_API_BASE}/me/player",
                    headers={"Authorization": f"Bearer {token}"}
                )
                
                if response.status_code == 204:
                    # No active playback
                    new_state = {"is_playing": False}
                elif response.status_code == 200:
                    new_state = response.json()
                else:
                    # Error - wait and retry
                    await asyncio.sleep(5)
                    continue
            
            # Check if state changed
            old_state = last_playback_state.get(user_id, {})
            
            # Compare relevant fields
            state_changed = (
                new_state.get("is_playing") != old_state.get("is_playing") or
                new_state.get("item", {}).get("id") != old_state.get("item", {}).get("id") or
                abs((new_state.get("progress_ms", 0) - old_state.get("progress_ms", 0))) > 2000  # 2 second difference
            )
            
            if state_changed:
                last_playback_state[user_id] = new_state
                
                # Send update to client
                if user_id in spotify_connections:
                    try:
                        await spotify_connections[user_id].send_json({
                            "type": "playback_update",
                            "state": new_state
                        })
                    except Exception as e:
                        print(f"Failed to send update to user {user_id}: {e}")
                        break
            
            # Poll every 1 second
            await asyncio.sleep(1)
            
        except Exception as e:
            print(f"Error polling Spotify for user {user_id}: {e}")
            await asyncio.sleep(5)


@router.websocket("/ws")
async def spotify_websocket(websocket: WebSocket):
    """WebSocket endpoint for real-time Spotify playback updates"""
    await websocket.accept()
    user_id = None
    
    try:
        # Authenticate user via token
        token = websocket.query_params.get("token")
        if not token:
            await websocket.close(code=1008, reason="Authentication required")
            return
        
        db = get_database()
        current_user = await get_current_user(token=token, db=db)
        user_id = str(current_user.id)
        
        # Check if user has Spotify connected
        if not current_user.spotify_access_token:
            await websocket.send_json({
                "type": "error",
                "message": "Spotify not connected"
            })
            await websocket.close(code=1008, reason="Spotify not connected")
            return
        
        # Store connection
        spotify_connections[user_id] = websocket
        
        # Send initial state
        try:
            token = await get_valid_spotify_token(current_user)
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    f"{SPOTIFY_API_BASE}/me/player",
                    headers={"Authorization": f"Bearer {token}"}
                )
                
                if response.status_code == 204:
                    initial_state = {"is_playing": False}
                elif response.status_code == 200:
                    initial_state = response.json()
                else:
                    initial_state = {"is_playing": False}
            
            last_playback_state[user_id] = initial_state
            await websocket.send_json({
                "type": "initial_state",
                "state": initial_state
            })
        except Exception as e:
            print(f"Failed to get initial state: {e}")
        
        # Start polling in background
        poll_task = asyncio.create_task(poll_spotify_state(user_id, current_user))
        
        # Keep connection alive and handle incoming messages
        while True:
            try:
                message = await websocket.receive_text()
                data = json.loads(message)
                
                # Handle ping/pong
                if data.get("type") == "ping":
                    await websocket.send_json({"type": "pong"})
                
            except WebSocketDisconnect:
                break
            except Exception as e:
                print(f"WebSocket error: {e}")
                break
        
        # Cancel polling task
        poll_task.cancel()
        
    except HTTPException as e:
        print(f"WebSocket authentication error: {e.detail}")
        await websocket.close(code=1008, reason="Authentication failed")
    except Exception as e:
        print(f"WebSocket error: {e}")
    finally:
        # Clean up
        if user_id:
            spotify_connections.pop(user_id, None)
            last_playback_state.pop(user_id, None)

