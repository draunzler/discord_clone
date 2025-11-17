from fastapi import APIRouter, Depends
from datetime import datetime
from app.models.user import UserCreate, UserLogin, UserResponse, UserInDB
from app.models.auth import Token, RefreshTokenRequest
from app.core.exceptions import (
    EmailAlreadyExistsException,
    UsernameAlreadyExistsException,
    InvalidCredentialsException
)
from app.utils.auth import (
    get_password_hash, 
    authenticate_user, 
    create_access_token, 
    create_refresh_token,
    verify_token,
    get_user_by_email,
    get_current_user
)
from app.db.mongo import get_database
import logging

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=UserResponse)
async def register_user(user_data: UserCreate):
    """Register a new user"""
    db = get_database()
    
    # Extract fields immediately to avoid passing whole model
    username = user_data.username
    email = user_data.email
    password = user_data.password
    
    
    # Check if user already exists
    existing_user = await db.users.find_one({"email": email})
    if existing_user:
        raise EmailAlreadyExistsException()
    
    # Check if username already exists
    existing_username = await db.users.find_one({"username": username})
    if existing_username:
        raise UsernameAlreadyExistsException()
    
    # Hash password with only the extracted string
    password_hash = get_password_hash(password)
    
    # Create new user document
    user_dict = {
        "username": username,
        "email": email,
        "password_hash": password_hash,
        "created_at": datetime.utcnow(),
        "avatar_url": None
    }
    
    result = await db.users.insert_one(user_dict)
    user_dict["id"] = str(result.inserted_id)
    
    return UserResponse(**user_dict)


@router.post("/login", response_model=Token)
async def login(user_credentials: UserLogin):
    """Login user and return JWT tokens"""
    db = get_database()
    
    # Extract credentials immediately
    email = user_credentials.email
    password = user_credentials.password
    
    # Find user by email
    user_doc = await db.users.find_one({"email": email})
    if not user_doc:
        raise InvalidCredentialsException()
    
    user_doc["id"] = user_doc["_id"]
    user = UserInDB(**user_doc)
    
    # Authenticate user with extracted password string
    if not authenticate_user(email, password, user):
        raise InvalidCredentialsException()
    
    # Create tokens
    access_token = create_access_token(data={"sub": user.email})
    refresh_token = create_refresh_token(data={"sub": user.email})
    
    return Token(access_token=access_token, refresh_token=refresh_token)


@router.post("/refresh", response_model=Token)
async def refresh_token(refresh_data: RefreshTokenRequest):
    """Refresh access token using refresh token"""
    token_data = verify_token(refresh_data.refresh_token, token_type="refresh")
    
    # Create new tokens
    access_token = create_access_token(data={"sub": token_data.email})
    refresh_token = create_refresh_token(data={"sub": token_data.email})
    
    return Token(access_token=access_token, refresh_token=refresh_token)


@router.get("/me", response_model=UserResponse)
async def get_current_user_info(current_user: UserInDB = Depends(get_current_user)):
    """Get current user information"""
    return UserResponse(
        id=str(current_user.id),
        username=current_user.username,
        email=current_user.email,
        created_at=current_user.created_at,
        avatar_url=current_user.avatar_url,
        banner_url=current_user.banner_url,
        bio=current_user.bio,
        pronouns=current_user.pronouns,
        tags=current_user.tags,
        theme_colors=current_user.theme_colors,
        status=current_user.status,
        last_seen=current_user.last_seen
    )

