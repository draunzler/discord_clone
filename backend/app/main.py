from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError
from contextlib import asynccontextmanager
import logging
from app.core.config import settings
from app.db.mongo import connect_to_mongo, close_mongo_connection
from app.core.error_handlers import (
    http_exception_handler,
    validation_exception_handler,
    python_validation_exception_handler,
    general_exception_handler
)
from app.api.routes import auth, servers, channels, messages, upload, ws, roles, invites, direct_messages, friends, mentions, members, users, voice, spotify, youtube, calendar, imagen, ai_text, tenor, build

# Configure logging
logging.basicConfig(
    level=logging.INFO if settings.environment == "production" else logging.DEBUG,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Disable pymongo/motor verbose logging
logging.getLogger("pymongo").setLevel(logging.WARNING)
logging.getLogger("motor").setLevel(logging.WARNING)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    await connect_to_mongo()
    yield
    # Shutdown
    await close_mongo_connection()


# Create FastAPI app
app = FastAPI(
    title="ChillChat API",
    description="Discord-style chat application API",
    version="1.0.0",
    lifespan=lifespan
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Request logging middleware
@app.middleware("http")
async def log_requests(request: Request, call_next):
    try:
        response = await call_next(request)
        return response
    except Exception as e:
        raise

# Exception handlers (order matters - most specific first)
app.add_exception_handler(HTTPException, http_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)
app.add_exception_handler(ValidationError, python_validation_exception_handler)
app.add_exception_handler(Exception, general_exception_handler)

# Health check endpoint
@app.get("/health")
async def health_check():
    return {"status": "healthy", "service": "ChillChat API"}

# Include routers
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(servers.router)
app.include_router(channels.router)
app.include_router(messages.router)
app.include_router(upload.router)
app.include_router(roles.router)
app.include_router(invites.router)
app.include_router(direct_messages.router)
app.include_router(friends.router)
app.include_router(mentions.router)
app.include_router(members.router)
app.include_router(voice.router)
app.include_router(spotify.router)
app.include_router(youtube.router)
app.include_router(calendar.router)
app.include_router(imagen.router)
app.include_router(ai_text.router)
app.include_router(tenor.router)
app.include_router(build.router)
app.include_router(ws.router)

# Root endpoint
@app.get("/")
async def root():
    return {"message": "Welcome to ChillChat API", "docs": "/docs"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=True)

