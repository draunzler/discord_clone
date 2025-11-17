from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from app.core.config import settings
from typing import Optional


class MongoManager:
    client: Optional[AsyncIOMotorClient] = None
    database: Optional[AsyncIOMotorDatabase] = None


mongo_manager = MongoManager()


async def connect_to_mongo():
    """Create database connection"""
    mongo_manager.client = AsyncIOMotorClient(settings.mongo_uri)
    mongo_manager.database = mongo_manager.client.chillchat
    print("Connected to MongoDB")


async def close_mongo_connection():
    """Close database connection"""
    if mongo_manager.client:
        mongo_manager.client.close()
        print("Disconnected from MongoDB")


def get_database() -> AsyncIOMotorDatabase:
    """Get database instance"""
    return mongo_manager.database

