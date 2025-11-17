from fastapi import HTTPException, status


class ChillChatException(HTTPException):
    """Base exception for ChillChat API"""
    def __init__(self, status_code: int, detail: str):
        super().__init__(status_code=status_code, detail=detail)


class UnauthorizedException(ChillChatException):
    """Raised when user is not authenticated"""
    def __init__(self, detail: str = "Not authenticated"):
        super().__init__(status_code=status.HTTP_401_UNAUTHORIZED, detail=detail)


class ForbiddenException(ChillChatException):
    """Raised when user doesn't have permission"""
    def __init__(self, detail: str = "Access forbidden"):
        super().__init__(status_code=status.HTTP_403_FORBIDDEN, detail=detail)


class NotFoundException(ChillChatException):
    """Raised when resource is not found"""
    def __init__(self, detail: str = "Resource not found"):
        super().__init__(status_code=status.HTTP_404_NOT_FOUND, detail=detail)


class BadRequestException(ChillChatException):
    """Raised when request is invalid"""
    def __init__(self, detail: str = "Bad request"):
        super().__init__(status_code=status.HTTP_400_BAD_REQUEST, detail=detail)


class ConflictException(ChillChatException):
    """Raised when there's a conflict (e.g., duplicate resource)"""
    def __init__(self, detail: str = "Resource already exists"):
        super().__init__(status_code=status.HTTP_409_CONFLICT, detail=detail)


class ValidationException(ChillChatException):
    """Raised when validation fails"""
    def __init__(self, detail: str = "Validation failed"):
        super().__init__(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=detail)


class RateLimitException(ChillChatException):
    """Raised when rate limit is exceeded"""
    def __init__(self, detail: str = "Rate limit exceeded"):
        super().__init__(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=detail)


class ServerException(ChillChatException):
    """Raised when internal server error occurs"""
    def __init__(self, detail: str = "Internal server error"):
        super().__init__(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=detail)


# Specific exceptions for common scenarios
class UserNotFoundException(NotFoundException):
    def __init__(self):
        super().__init__(detail="User not found")


class ServerNotFoundException(NotFoundException):
    def __init__(self):
        super().__init__(detail="Server not found")


class ChannelNotFoundException(NotFoundException):
    def __init__(self):
        super().__init__(detail="Channel not found")


class MessageNotFoundException(NotFoundException):
    def __init__(self):
        super().__init__(detail="Message not found")


class InvalidCredentialsException(UnauthorizedException):
    def __init__(self):
        super().__init__(detail="Incorrect email or password")


class InvalidTokenException(UnauthorizedException):
    def __init__(self):
        super().__init__(detail="Could not validate credentials")


class EmailAlreadyExistsException(ConflictException):
    def __init__(self):
        super().__init__(detail="Email already registered")


class UsernameAlreadyExistsException(ConflictException):
    def __init__(self):
        super().__init__(detail="Username already taken")


class NoAccessToServerException(ForbiddenException):
    def __init__(self):
        super().__init__(detail="You don't have access to this server")


class NoAccessToChannelException(ForbiddenException):
    def __init__(self):
        super().__init__(detail="You don't have access to this channel")


class NotServerOwnerException(ForbiddenException):
    def __init__(self):
        super().__init__(detail="Only server owner can perform this action")


class InvalidObjectIdException(BadRequestException):
    def __init__(self, resource: str = "Resource"):
        super().__init__(detail=f"Invalid {resource} ID")


class FileTooLargeException(BadRequestException):
    def __init__(self):
        super().__init__(detail="File too large. Maximum size is 10MB")


class FileTypeNotAllowedException(BadRequestException):
    def __init__(self, allowed_types: str):
        super().__init__(detail=f"File type not allowed. Allowed types: {allowed_types}")

