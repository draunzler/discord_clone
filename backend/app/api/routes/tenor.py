from fastapi import APIRouter, Depends, HTTPException, Query
from app.models.user import UserInDB
from app.utils.auth import get_current_user
from app.core.config import settings
import logging
import requests
from typing import Optional

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/tenor", tags=["tenor"])

TENOR_API_URL = "https://tenor.googleapis.com/v2"


@router.get("/search")
async def search_gifs(
    q: str = Query(..., description="Search query"),
    limit: int = Query(20, ge=1, le=50, description="Number of results"),
    pos: Optional[str] = Query(None, description="Position for pagination"),
    current_user: UserInDB = Depends(get_current_user)
):
    """Search for GIFs using Tenor API"""
    
    if not settings.tenor_api_key:
        raise HTTPException(
            status_code=503,
            detail="Tenor API is not configured. Please set TENOR_API_KEY."
        )
    
    try:
        params = {
            "key": settings.tenor_api_key,
            "q": q,
            "limit": limit,
            "media_filter": "gif,tinygif",
            "contentfilter": "medium"
        }
        
        if pos:
            params["pos"] = pos
        
        response = requests.get(
            f"{TENOR_API_URL}/search",
            params=params,
            timeout=10
        )
        
        if response.status_code != 200:
            logger.error(f"Tenor API error: {response.text}")
            raise HTTPException(
                status_code=response.status_code,
                detail="Failed to search GIFs"
            )
        
        data = response.json()
        return {
            "results": data.get("results", []),
            "next": data.get("next", None)
        }
    
    except requests.exceptions.Timeout:
        raise HTTPException(
            status_code=504,
            detail="GIF search timed out"
        )
    except requests.exceptions.RequestException as e:
        logger.error(f"Request error: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to search GIFs: {str(e)}"
        )


@router.get("/trending")
async def get_trending_gifs(
    limit: int = Query(20, ge=1, le=50, description="Number of results"),
    pos: Optional[str] = Query(None, description="Position for pagination"),
    current_user: UserInDB = Depends(get_current_user)
):
    """Get trending GIFs from Tenor"""
    
    if not settings.tenor_api_key:
        raise HTTPException(
            status_code=503,
            detail="Tenor API is not configured. Please set TENOR_API_KEY."
        )
    
    try:
        params = {
            "key": settings.tenor_api_key,
            "limit": limit,
            "media_filter": "gif,tinygif",
            "contentfilter": "medium"
        }
        
        if pos:
            params["pos"] = pos
        
        response = requests.get(
            f"{TENOR_API_URL}/featured",
            params=params,
            timeout=10
        )
        
        if response.status_code != 200:
            logger.error(f"Tenor API error: {response.text}")
            raise HTTPException(
                status_code=response.status_code,
                detail="Failed to fetch trending GIFs"
            )
        
        data = response.json()
        return {
            "results": data.get("results", []),
            "next": data.get("next", None)
        }
    
    except requests.exceptions.Timeout:
        raise HTTPException(
            status_code=504,
            detail="Trending GIFs request timed out"
        )
    except requests.exceptions.RequestException as e:
        logger.error(f"Request error: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch trending GIFs: {str(e)}"
        )


@router.get("/suggestions")
async def get_search_suggestions(
    q: str = Query(..., description="Search query"),
    limit: int = Query(10, ge=1, le=20, description="Number of suggestions"),
    current_user: UserInDB = Depends(get_current_user)
):
    """Get search suggestions from Tenor"""
    
    if not settings.tenor_api_key:
        raise HTTPException(
            status_code=503,
            detail="Tenor API is not configured. Please set TENOR_API_KEY."
        )
    
    try:
        params = {
            "key": settings.tenor_api_key,
            "q": q,
            "limit": limit
        }
        
        response = requests.get(
            f"{TENOR_API_URL}/search_suggestions",
            params=params,
            timeout=5
        )
        
        if response.status_code != 200:
            logger.error(f"Tenor API error: {response.text}")
            return {"results": []}
        
        data = response.json()
        return {"results": data.get("results", [])}
    
    except Exception as e:
        logger.error(f"Error fetching suggestions: {str(e)}")
        return {"results": []}




