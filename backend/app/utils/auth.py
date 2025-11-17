from datetime import datetime, timedelta
from jose import JWTError, jwt
import bcrypt
from fastapi import Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.core.config import settings
from app.core.exceptions import InvalidTokenException, UserNotFoundException
from app.models.auth import TokenData
from app.models.user import UserInDB
from app.db.mongo import get_database
import hashlib
import logging

logger = logging.getLogger(__name__)

# JWT token scheme
security = HTTPBearer()


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """Verify a password against its hash using bcrypt directly"""
    password_bytes = _normalize_password_to_bytes(plain_password)
    return bcrypt.checkpw(password_bytes, hashed_password.encode('utf-8'))


def _normalize_password_to_bytes(password: str) -> bytes:
    """Ensure password is <=72 bytes for bcrypt by pre-hashing if needed."""
    
    password_bytes = password.encode("utf-8")
    
    if len(password_bytes) > 72:
        # Pre-hash long passwords with SHA256 to get fixed 32-byte output
        return hashlib.sha256(password_bytes).digest()
    
    return password_bytes


def get_password_hash(password: str) -> str:
    """Hash password safely with bcrypt directly"""
    
    password_bytes = _normalize_password_to_bytes(password)
    
    # Generate salt and hash using bcrypt directly
    salt = bcrypt.gensalt(rounds=12)
    hashed = bcrypt.hashpw(password_bytes, salt)
    
    return hashed.decode('utf-8')


def create_access_token(data: dict, expires_delta: timedelta = None):
    """Create JWT access token"""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(days=settings.access_token_expire_days)
    
    to_encode.update({"exp": expire, "type": "access"})
    encoded_jwt = jwt.encode(to_encode, settings.jwt_secret, algorithm="HS256")
    return encoded_jwt


def create_refresh_token(data: dict, expires_delta: timedelta = None):
    """Create JWT refresh token"""
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.utcnow() + expires_delta
    else:
        expire = datetime.utcnow() + timedelta(days=settings.refresh_token_expire_days)
    
    to_encode.update({"exp": expire, "type": "refresh"})
    encoded_jwt = jwt.encode(to_encode, settings.jwt_secret, algorithm="HS256")
    return encoded_jwt


def verify_token(token: str, token_type: str = "access"):
    """Verify JWT token"""
    try:
        payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
        email: str = payload.get("sub")
        token_type_check: str = payload.get("type")
        
        if email is None or token_type_check != token_type:
            raise InvalidTokenException()
            
        return TokenData(email=email)
    except JWTError:
        raise InvalidTokenException()


async def get_user_by_email(email: str) -> UserInDB:
    """Get user from database by email"""
    db = get_database()
    user_doc = await db.users.find_one({"email": email})
    
    if user_doc:
        user_doc["id"] = user_doc["_id"]
        return UserInDB(**user_doc)
    return None


async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> UserInDB:
    """Get current authenticated user"""
    token = credentials.credentials
    token_data = verify_token(token)
    user = await get_user_by_email(email=token_data.email)
    
    if user is None:
        raise UserNotFoundException()
    return user


def authenticate_user(email: str, password: str, user: UserInDB) -> bool:
    """Authenticate user with email and password"""
    if not user:
        return False
    if not verify_password(password, user.password_hash):
        return False
    return True

