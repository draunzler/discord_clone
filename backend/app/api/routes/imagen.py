from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse
from pydantic import BaseModel
from app.models.user import UserInDB
from app.utils.auth import get_current_user
from app.utils.rate_limiter import rate_limiter
from app.core.config import settings
from app.db.mongo import get_database
from io import BytesIO
import logging
import requests
from PIL import Image
from datetime import datetime
from typing import Optional
import uuid
import os
import base64
from pathlib import Path

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/imagen", tags=["imagen"])

# Create generated_images directory if it doesn't exist
GENERATED_IMAGES_DIR = Path("generated_images")
GENERATED_IMAGES_DIR.mkdir(exist_ok=True)

# Hugging Face API endpoint for Stable Diffusion XL
HF_API_URL = "https://api-inference.huggingface.co/models/stabilityai/stable-diffusion-xl-base-1.0"


class ImageGenerationRequest(BaseModel):
    prompt: str
    number_of_images: int = 4
    channel_id: Optional[str] = None
    dm_channel_id: Optional[str] = None


class ImageGenerationResponse(BaseModel):
    images: list[str]  # Image URLs from database
    prompt: str
    saved_image_ids: list[str]  # IDs of saved images in DB


@router.post("/generate", response_model=ImageGenerationResponse)
async def generate_images(
    request_data: ImageGenerationRequest,
    request: Request,
    current_user: UserInDB = Depends(get_current_user)
):
    """Generate images using Hugging Face's Stable Diffusion XL API"""
    
    # Check rate limit
    rate_limiter.check_rate_limit(request, "imagen_generate")
    
    # Validate API token
    if not settings.hf_token:
        raise HTTPException(
            status_code=503,
            detail="Image generation service is not configured. Please set HF_TOKEN in environment variables."
        )
    
    # Validate number of images
    if request_data.number_of_images < 1 or request_data.number_of_images > 4:
        raise HTTPException(
            status_code=400,
            detail="Number of images must be between 1 and 4"
        )
    
    # Validate prompt
    if not request_data.prompt or len(request_data.prompt.strip()) == 0:
        raise HTTPException(
            status_code=400,
            detail="Prompt cannot be empty"
        )
    
    if len(request_data.prompt) > 1000:
        raise HTTPException(
            status_code=400,
            detail="Prompt is too long (max 1000 characters)"
        )
    
    try:
        logger.info(f"Generating {request_data.number_of_images} images for prompt: {request_data.prompt[:50]}...")
        
        # Prepare headers
        headers = {
            "Authorization": f"Bearer {settings.hf_token}",
            "Content-Type": "application/json"
        }
        
        db = get_database()
        
        # Generate multiple images by making multiple requests
        image_urls = []
        saved_image_ids = []
        
        for i in range(request_data.number_of_images):
            logger.info(f"Generating image {i + 1}/{request_data.number_of_images}...")
            
            # Make request to Hugging Face API
            response = requests.post(
                HF_API_URL,
                headers=headers,
                json={"inputs": request_data.prompt},
                timeout=60  # 60 second timeout
            )
            
            if response.status_code == 503:
                # Model is loading, retry once after a short delay
                import time
                logger.warning("Model is loading, waiting 5 seconds before retry...")
                time.sleep(5)
                response = requests.post(
                    HF_API_URL,
                    headers=headers,
                    json={"inputs": request_data.prompt},
                    timeout=60
                )
            
            if response.status_code != 200:
                error_detail = response.text
                logger.error(f"Hugging Face API error: {error_detail}")
                raise HTTPException(
                    status_code=response.status_code,
                    detail=f"Image generation failed: {error_detail}"
                )
            
            # Check if response is JSON (base64) or binary
            content_type = response.headers.get('content-type', '')
            
            if 'application/json' in content_type:
                # Response is JSON with base64 image
                response_data = response.json()
                logger.info(f"Response data: {response_data}")
                base64_image = response_data.get('image', '')
                
                # Remove data URL prefix if present
                if base64_image.startswith('data:image'):
                    base64_image = base64_image.split(',')[1]
                
                # Decode base64 to bytes
                image_bytes = base64.b64decode(base64_image)
                image = Image.open(BytesIO(image_bytes))
            else:
                # Response is binary image data
                image_bytes = response.content
                image = Image.open(BytesIO(image_bytes))
            
            # Save image to disk in generated_images folder
            filename = f"{uuid.uuid4()}.png"
            file_path = GENERATED_IMAGES_DIR / filename
            image.save(file_path, format="PNG")
            
            image_url = f"/api/imagen/files/{filename}"
            
            # Save to database
            image_doc = {
                "prompt": request_data.prompt,
                "image_url": image_url,
                "user_id": current_user.id,
                "channel_id": request_data.channel_id,
                "dm_channel_id": request_data.dm_channel_id,
                "created_at": datetime.utcnow(),
                "model": "stable-diffusion-xl-base-1.0"
            }
            
            result = await db.generated_images.insert_one(image_doc)
            saved_image_ids.append(str(result.inserted_id))
            
            # Add image URL to response
            image_urls.append(image_url)
        
        logger.info(f"Successfully generated and saved {len(image_urls)} images")
        
        return ImageGenerationResponse(
            images=image_urls,
            prompt=request_data.prompt,
            saved_image_ids=saved_image_ids
        )
    
    except requests.exceptions.Timeout:
        logger.error("Request to Hugging Face API timed out")
        raise HTTPException(
            status_code=504,
            detail="Image generation timed out. Please try again."
        )
    except requests.exceptions.RequestException as e:
        logger.error(f"Request error: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to communicate with image generation service: {str(e)}"
        )
    except Exception as e:
        logger.error(f"Error generating images: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to generate images: {str(e)}"
        )


@router.get("/history", response_model=list)
async def get_user_generated_images(
    current_user: UserInDB = Depends(get_current_user),
    limit: int = 50
):
    """Get user's generated images history"""
    db = get_database()
    
    try:
        cursor = db.generated_images.find(
            {"user_id": current_user.id}
        ).sort("created_at", -1).limit(limit)
        
        images = []
        async for doc in cursor:
            # Convert ObjectIds to strings
            channel_id = doc.get("channel_id")
            dm_channel_id = doc.get("dm_channel_id")
            user_id = doc.get("user_id")
            
            images.append({
                "id": str(doc["_id"]),
                "prompt": doc["prompt"],
                "image_url": doc["image_url"],
                "user_id": str(user_id) if user_id else None,
                "channel_id": str(channel_id) if channel_id else None,
                "dm_channel_id": str(dm_channel_id) if dm_channel_id else None,
                "created_at": doc["created_at"].isoformat(),
                "model": doc.get("model", "stable-diffusion-xl-base-1.0")
            })
        
        return images
    except Exception as e:
        logger.error(f"Error fetching generated images: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch generated images: {str(e)}"
        )


@router.get("/channel/{channel_id}", response_model=list)
async def get_channel_generated_images(
    channel_id: str,
    current_user: UserInDB = Depends(get_current_user),
    limit: int = 50
):
    """Get generated images for a specific channel"""
    db = get_database()
    
    try:
        cursor = db.generated_images.find(
            {"channel_id": channel_id}
        ).sort("created_at", -1).limit(limit)
        
        images = []
        async for doc in cursor:
            # Convert ObjectIds to strings
            channel_id_val = doc.get("channel_id")
            dm_channel_id = doc.get("dm_channel_id")
            user_id = doc.get("user_id")
            
            images.append({
                "id": str(doc["_id"]),
                "prompt": doc["prompt"],
                "image_url": doc["image_url"],
                "user_id": str(user_id) if user_id else None,
                "channel_id": str(channel_id_val) if channel_id_val else None,
                "dm_channel_id": str(dm_channel_id) if dm_channel_id else None,
                "created_at": doc["created_at"].isoformat(),
                "model": doc.get("model", "stable-diffusion-xl-base-1.0")
            })
        
        return images
    except Exception as e:
        logger.error(f"Error fetching channel images: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=f"Failed to fetch channel images: {str(e)}"
        )


@router.get("/files/{filename}")
async def get_generated_image(filename: str):
    """Serve generated image files"""
    file_path = GENERATED_IMAGES_DIR / filename
    
    if not file_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Image not found"
        )
    
    return FileResponse(
        path=file_path,
        filename=filename,
        media_type='image/png'
    )