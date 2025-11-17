"""
YouTube Integration API Routes

This module provides YouTube integration using Google OAuth 2.0 and YouTube Data API v3.

Setup Instructions:
1. Go to Google Cloud Console (https://console.cloud.google.com/)
2. Create a new project or select an existing one
3. Enable YouTube Data API v3
4. Create OAuth 2.0 credentials (Web application)
   - Add authorized redirect URIs: http://localhost:8000/api/youtube/callback
5. Create an API Key (for YouTube Data API)
6. Add to backend/.env:
   GOOGLE_CLIENT_ID=your_client_id_here
   GOOGLE_CLIENT_SECRET=your_client_secret_here
   GOOGLE_API_KEY=your_api_key_here
   YOUTUBE_REDIRECT_URI=http://localhost:8000/api/youtube/callback
"""

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect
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

router = APIRouter(prefix="/api/youtube", tags=["youtube"])

# YouTube OAuth Configuration
GOOGLE_CLIENT_ID = os.getenv("GOOGLE_CLIENT_ID")
GOOGLE_CLIENT_SECRET = os.getenv("GOOGLE_CLIENT_SECRET")
GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY")
YOUTUBE_REDIRECT_URI = os.getenv("YOUTUBE_REDIRECT_URI", "http://localhost:8000/api/youtube/callback")
YOUTUBE_SCOPES = " ".join([
    "https://www.googleapis.com/auth/youtube.readonly",
    "https://www.googleapis.com/auth/youtube.force-ssl",
    "https://www.googleapis.com/auth/youtubepartner"
])

GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token"
YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3"


@router.get("/login")
async def youtube_login(
    current_user: UserInDB = Depends(get_current_user)
):
    """Initiate YouTube OAuth flow"""
    if not GOOGLE_CLIENT_ID or not GOOGLE_CLIENT_SECRET:
        raise HTTPException(status_code=500, detail="Google OAuth credentials not configured")
    
    params = {
        "client_id": GOOGLE_CLIENT_ID,
        "redirect_uri": YOUTUBE_REDIRECT_URI,
        "response_type": "code",
        "scope": YOUTUBE_SCOPES,
        "access_type": "offline",
        "prompt": "consent",
        "state": str(current_user.id)
    }
    
    auth_url = f"{GOOGLE_AUTH_URL}?{urlencode(params)}"
    return {"auth_url": auth_url}


@router.get("/callback")
async def youtube_callback(
    code: str = Query(...),
    state: str = Query(...),
    error: Optional[str] = Query(None)
):
    """Handle YouTube OAuth callback"""
    if error:
        raise HTTPException(status_code=400, detail=f"YouTube authorization failed: {error}")
    
    if not GOOGLE_CLIENT_ID or not GOOGLE_CLIENT_SECRET:
        raise HTTPException(status_code=500, detail="Google OAuth credentials not configured")
    
    # Exchange code for tokens
    async with httpx.AsyncClient() as client:
        response = await client.post(
            GOOGLE_TOKEN_URL,
            data={
                "code": code,
                "client_id": GOOGLE_CLIENT_ID,
                "client_secret": GOOGLE_CLIENT_SECRET,
                "redirect_uri": YOUTUBE_REDIRECT_URI,
                "grant_type": "authorization_code"
            },
            headers={"Content-Type": "application/x-www-form-urlencoded"}
        )
        
        if response.status_code != 200:
            raise HTTPException(status_code=400, detail="Failed to exchange authorization code")
        
        tokens = response.json()
    
    # Update user with YouTube tokens
    db = get_database()
    expires_at = datetime.utcnow() + timedelta(seconds=tokens["expires_in"])
    
    await db.users.update_one(
        {"_id": ObjectId(state)},
        {"$set": {
            "youtube_access_token": tokens["access_token"],
            "youtube_refresh_token": tokens.get("refresh_token"),
            "youtube_token_expires_at": expires_at
        }}
    )
    
    # Redirect back to frontend
    frontend_url = os.getenv("FRONTEND_URL", "http://localhost:3000")
    return RedirectResponse(url=f"{frontend_url}/youtube?connected=true")


async def get_valid_youtube_token(current_user: UserInDB) -> str:
    """Get a valid YouTube access token, refreshing if necessary"""
    if not current_user.youtube_access_token:
        raise HTTPException(status_code=401, detail="YouTube not connected")
    
    # Check if token is expired or about to expire (within 5 minutes)
    if current_user.youtube_token_expires_at and \
       current_user.youtube_token_expires_at <= datetime.utcnow() + timedelta(minutes=5):
        # Refresh token
        if not current_user.youtube_refresh_token:
            raise HTTPException(status_code=401, detail="YouTube refresh token not available")
        
        async with httpx.AsyncClient() as client:
            response = await client.post(
                GOOGLE_TOKEN_URL,
                data={
                    "client_id": GOOGLE_CLIENT_ID,
                    "client_secret": GOOGLE_CLIENT_SECRET,
                    "refresh_token": current_user.youtube_refresh_token,
                    "grant_type": "refresh_token"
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
                        "youtube_access_token": tokens["access_token"],
                        "youtube_token_expires_at": expires_at
                    }}
                )
                return tokens["access_token"]
    
    return current_user.youtube_access_token


@router.get("/status")
async def get_youtube_status(
    current_user: UserInDB = Depends(get_current_user)
):
    """Check if user has connected YouTube"""
    return {
        "connected": bool(current_user.youtube_access_token),
        "expires_at": current_user.youtube_token_expires_at
    }


@router.post("/disconnect")
async def disconnect_youtube(
    current_user: UserInDB = Depends(get_current_user)
):
    """Disconnect YouTube account"""
    db = get_database()
    await db.users.update_one(
        {"_id": current_user.id},
        {"$unset": {
            "youtube_access_token": "",
            "youtube_refresh_token": "",
            "youtube_token_expires_at": ""
        }}
    )
    return {"success": True}


@router.get("/search")
async def search_youtube(
    q: str = Query(...),
    type: str = Query("video", regex="^(video|playlist|channel)$"),
    max_results: int = Query(20, ge=1, le=50),
    current_user: UserInDB = Depends(get_current_user)
):
    """Search YouTube for videos, playlists, or channels"""
    token = await get_valid_youtube_token(current_user)
    
    params = {
        "part": "snippet",
        "q": q,
        "type": type,
        "maxResults": max_results,
        "key": GOOGLE_API_KEY
    }
    
    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{YOUTUBE_API_BASE}/search",
            params=params,
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code != 200:
            raise HTTPException(status_code=response.status_code, detail="Failed to search YouTube")
        
        return response.json()


@router.get("/playlists")
async def get_user_playlists(
    max_results: int = Query(20, ge=1, le=50),
    current_user: UserInDB = Depends(get_current_user)
):
    """Get user's YouTube playlists"""
    token = await get_valid_youtube_token(current_user)
    
    params = {
        "part": "snippet,contentDetails",
        "mine": "true",
        "maxResults": max_results,
        "key": GOOGLE_API_KEY
    }
    
    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{YOUTUBE_API_BASE}/playlists",
            params=params,
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code != 200:
            raise HTTPException(status_code=response.status_code, detail="Failed to get playlists")
        
        return response.json()


@router.get("/playlist/{playlist_id}/items")
async def get_playlist_items(
    playlist_id: str,
    max_results: int = Query(50, ge=1, le=50),
    current_user: UserInDB = Depends(get_current_user)
):
    """Get items from a playlist"""
    token = await get_valid_youtube_token(current_user)
    
    params = {
        "part": "snippet,contentDetails",
        "playlistId": playlist_id,
        "maxResults": max_results,
        "key": GOOGLE_API_KEY
    }
    
    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{YOUTUBE_API_BASE}/playlistItems",
            params=params,
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code != 200:
            raise HTTPException(status_code=response.status_code, detail="Failed to get playlist items")
        
        return response.json()


@router.get("/video/{video_id}")
async def get_video_details(
    video_id: str,
    current_user: UserInDB = Depends(get_current_user)
):
    """Get video details"""
    token = await get_valid_youtube_token(current_user)
    
    params = {
        "part": "snippet,contentDetails,statistics",
        "id": video_id,
        "key": GOOGLE_API_KEY
    }
    
    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{YOUTUBE_API_BASE}/videos",
            params=params,
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code != 200:
            raise HTTPException(status_code=response.status_code, detail="Failed to get video details")
        
        return response.json()


@router.get("/liked-videos")
async def get_liked_videos(
    max_results: int = Query(20, ge=1, le=50),
    current_user: UserInDB = Depends(get_current_user)
):
    """Get user's liked videos"""
    token = await get_valid_youtube_token(current_user)
    
    params = {
        "part": "snippet,contentDetails",
        "myRating": "like",
        "type": "video",
        "maxResults": max_results,
        "key": GOOGLE_API_KEY
    }
    
    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{YOUTUBE_API_BASE}/videos",
            params=params,
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code != 200:
            raise HTTPException(status_code=response.status_code, detail="Failed to get liked videos")
        
        return response.json()


@router.get("/subscriptions")
async def get_subscriptions(
    max_results: int = Query(20, ge=1, le=50),
    current_user: UserInDB = Depends(get_current_user)
):
    """Get user's channel subscriptions"""
    token = await get_valid_youtube_token(current_user)
    
    params = {
        "part": "snippet,contentDetails",
        "mine": "true",
        "maxResults": max_results,
        "key": GOOGLE_API_KEY
    }
    
    async with httpx.AsyncClient() as client:
        response = await client.get(
            f"{YOUTUBE_API_BASE}/subscriptions",
            params=params,
            headers={"Authorization": f"Bearer {token}"}
        )
        
        if response.status_code != 200:
            raise HTTPException(status_code=response.status_code, detail="Failed to get subscriptions")
        
        return response.json()

