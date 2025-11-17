from fastapi import APIRouter, Depends, UploadFile, File
from fastapi.responses import FileResponse
import uuid
from pathlib import Path
from app.models.user import UserInDB
from app.core.exceptions import (
    FileTooLargeException,
    FileTypeNotAllowedException,
    NotFoundException
)
from app.utils.auth import get_current_user

router = APIRouter(prefix="/api/upload", tags=["upload"])

# Create uploads directory if it doesn't exist
UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

# Allowed file types and max size
ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".gif", ".pdf", ".txt", ".mp4", ".webm"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10MB


def get_file_extension(filename: str) -> str:
    """Get file extension in lowercase"""
    return Path(filename).suffix.lower()


def is_allowed_file(filename: str) -> bool:
    """Check if file type is allowed"""
    return get_file_extension(filename) in ALLOWED_EXTENSIONS


@router.post("/", response_model=dict)
async def upload_file(
    file: UploadFile = File(...),
    current_user: UserInDB = Depends(get_current_user)
):
    """Upload a file attachment"""
    
    # Check file size
    if file.size > MAX_FILE_SIZE:
        raise FileTooLargeException()
    
    # Check file type
    if not is_allowed_file(file.filename):
        raise FileTypeNotAllowedException(', '.join(ALLOWED_EXTENSIONS))
    
    # Generate unique filename
    file_extension = get_file_extension(file.filename)
    unique_filename = f"{uuid.uuid4()}{file_extension}"
    file_path = UPLOAD_DIR / unique_filename
    
    try:
        # Save file
        contents = await file.read()
        with open(file_path, "wb") as f:
            f.write(contents)
        
        # Return file info
        return {
            "filename": unique_filename,
            "original_filename": file.filename,
            "size": file.size,
            "url": f"/api/upload/files/{unique_filename}",
            "uploaded_by": str(current_user.id)
        }
        
    except Exception as e:
        # Clean up file if something went wrong
        if file_path.exists():
            file_path.unlink()
        
        from app.core.exceptions import ServerException
        raise ServerException("Failed to upload file")


@router.get("/files/{filename}")
async def get_uploaded_file(filename: str):
    """Serve uploaded files"""
    file_path = UPLOAD_DIR / filename
    
    if not file_path.exists():
        raise NotFoundException("File not found")
    
    return FileResponse(
        path=file_path,
        filename=filename,
        media_type='application/octet-stream'
    )

