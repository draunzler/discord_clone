from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Query
from typing import Dict, Set, Optional
import json
from datetime import datetime
from app.utils.auth import verify_token, get_user_by_email
from app.models.user import UserInDB
from app.db.mongo import get_database
from bson import ObjectId

router = APIRouter(tags=["websocket"])


class ConnectionManager:
    def __init__(self):
        # Store connections by user_id
        self.user_connections: Dict[str, Set[WebSocket]] = {}
        # Store channel subscriptions: {channel_id: {user_id: websocket}}
        self.channel_connections: Dict[str, Dict[str, WebSocket]] = {}
        # Store server subscriptions: {server_id: {user_id: websocket}}
        self.server_connections: Dict[str, Dict[str, WebSocket]] = {}
        # Store DM channel subscriptions: {dm_channel_id: {user_id: websocket}}
        self.dm_connections: Dict[str, Dict[str, WebSocket]] = {}
    
    async def connect(self, websocket: WebSocket, user_id: str):
        """Connect a user's websocket"""
        await websocket.accept()
        
        if user_id not in self.user_connections:
            self.user_connections[user_id] = set()
        
        self.user_connections[user_id].add(websocket)
        
        # Update user status to online
        db = get_database()
        await db.users.update_one(
            {"_id": ObjectId(user_id)},
            {"$set": {"status": "online", "last_seen": datetime.utcnow()}}
        )
        
        # Broadcast user online status to all servers they're in
        await self.broadcast_user_status(user_id, "online")
    
    def disconnect(self, websocket: WebSocket, user_id: str):
        """Disconnect a user's websocket"""
        if user_id in self.user_connections:
            self.user_connections[user_id].discard(websocket)
            
            # If no more connections, remove user and set offline
            if not self.user_connections[user_id]:
                del self.user_connections[user_id]
        
        # Clean up channel subscriptions
        for channel_id in list(self.channel_connections.keys()):
            if user_id in self.channel_connections[channel_id]:
                if self.channel_connections[channel_id][user_id] == websocket:
                    del self.channel_connections[channel_id][user_id]
                    if not self.channel_connections[channel_id]:
                        del self.channel_connections[channel_id]
        
        # Clean up server subscriptions
        for server_id in list(self.server_connections.keys()):
            if user_id in self.server_connections[server_id]:
                if self.server_connections[server_id][user_id] == websocket:
                    del self.server_connections[server_id][user_id]
                    if not self.server_connections[server_id]:
                        del self.server_connections[server_id]
        
        # Clean up DM subscriptions
        for dm_channel_id in list(self.dm_connections.keys()):
            if user_id in self.dm_connections[dm_channel_id]:
                if self.dm_connections[dm_channel_id][user_id] == websocket:
                    del self.dm_connections[dm_channel_id][user_id]
                    if not self.dm_connections[dm_channel_id]:
                        del self.dm_connections[dm_channel_id]
    
    def is_user_online(self, user_id: str) -> bool:
        """Check if a user is currently online (has active connections)"""
        return user_id in self.user_connections and len(self.user_connections[user_id]) > 0
    
    async def set_user_offline(self, user_id: str):
        """Set user status to offline if no active connections"""
        if user_id not in self.user_connections or not self.user_connections[user_id]:
            db = get_database()
            await db.users.update_one(
                {"_id": ObjectId(user_id)},
                {"$set": {"status": "offline", "last_seen": datetime.utcnow()}}
            )
            await self.broadcast_user_status(user_id, "offline")
    
    async def subscribe_to_channel(self, websocket: WebSocket, channel_id: str, user_id: str):
        """Subscribe a user to a channel for real-time updates"""
        if channel_id not in self.channel_connections:
            self.channel_connections[channel_id] = {}
        
        self.channel_connections[channel_id][user_id] = websocket
    
    async def subscribe_to_server(self, websocket: WebSocket, server_id: str, user_id: str):
        """Subscribe a user to a server for real-time updates"""
        if server_id not in self.server_connections:
            self.server_connections[server_id] = {}
        
        self.server_connections[server_id][user_id] = websocket
    
    async def subscribe_to_dm(self, websocket: WebSocket, dm_channel_id: str, user_id: str):
        """Subscribe a user to a DM channel"""
        if dm_channel_id not in self.dm_connections:
            self.dm_connections[dm_channel_id] = {}
        
        self.dm_connections[dm_channel_id][user_id] = websocket
    
    async def send_to_user(self, user_id: str, message: dict):
        """Send message to all of a user's connections"""
        if user_id not in self.user_connections:
            return
        
        disconnected = set()
        for websocket in self.user_connections[user_id]:
            try:
                await websocket.send_text(json.dumps(message))
            except:
                disconnected.add(websocket)
        
        # Clean up disconnected websockets
        for ws in disconnected:
            self.user_connections[user_id].discard(ws)
    
    async def broadcast_to_channel(self, channel_id: str, message: dict, exclude_user: str = None):
        """Broadcast message to all users in a channel"""
        if channel_id not in self.channel_connections:
            return
        
        disconnected = []
        for user_id, websocket in list(self.channel_connections[channel_id].items()):
            if exclude_user and user_id == exclude_user:
                continue
            
            try:
                await websocket.send_text(json.dumps(message))
            except:
                disconnected.append(user_id)
        
        # Clean up disconnected users
        for user_id in disconnected:
            if user_id in self.channel_connections[channel_id]:
                del self.channel_connections[channel_id][user_id]
    
    async def broadcast_to_server(self, server_id: str, message: dict, exclude_user: str = None):
        """Broadcast message to all users subscribed to a server"""
        if server_id not in self.server_connections:
            return
        
        disconnected = []
        for user_id, websocket in list(self.server_connections[server_id].items()):
            if exclude_user and user_id == exclude_user:
                continue
            
            try:
                await websocket.send_text(json.dumps(message))
            except:
                disconnected.append(user_id)
        
        # Clean up disconnected users
        for user_id in disconnected:
            if user_id in self.server_connections[server_id]:
                del self.server_connections[server_id][user_id]
    
    async def broadcast_to_dm(self, dm_channel_id: str, message: dict, exclude_user: str = None):
        """Broadcast message to all users in a DM channel"""
        if dm_channel_id not in self.dm_connections:
            return
        
        disconnected = []
        for user_id, websocket in list(self.dm_connections[dm_channel_id].items()):
            if exclude_user and user_id == exclude_user:
                continue
            
            try:
                await websocket.send_text(json.dumps(message))
            except:
                disconnected.append(user_id)
        
        # Clean up disconnected users
        for user_id in disconnected:
            if user_id in self.dm_connections[dm_channel_id]:
                del self.dm_connections[dm_channel_id][user_id]
    
    async def broadcast_user_status(self, user_id: str, status: str):
        """Broadcast user status change to all servers they're in"""
        db = get_database()
        
        # Find all servers user is in
        servers_cursor = db.servers.find({
            "$or": [
                {"owner_id": ObjectId(user_id)},
                {"members": ObjectId(user_id)}
            ]
        })
        
        message = {
            "type": "user_status",
            "user_id": user_id,
            "status": status,
            "timestamp": datetime.utcnow().isoformat()
        }
        
        async for server in servers_cursor:
            server_id = str(server["_id"])
            await self.broadcast_to_server(server_id, message, exclude_user=user_id)


manager = ConnectionManager()


async def authenticate_websocket_user(token: str) -> Optional[UserInDB]:
    """Authenticate user from WebSocket token"""
    try:
        token_data = verify_token(token)
        user = await get_user_by_email(token_data.email)
        return user
    except:
        return None


@router.websocket("/ws")
async def websocket_endpoint(
    websocket: WebSocket,
    token: Optional[str] = Query(None)
):
    """Main WebSocket endpoint for all real-time communications"""
    
    # Try to get token from query parameter or header
    if not token:
        protocols = websocket.headers.get("sec-websocket-protocol", "")
        if protocols:
            token = protocols.split(",")[0].strip()
    
    if not token:
        await websocket.close(code=1008, reason="Missing authentication token")
        return
    
    # Authenticate user
    user = await authenticate_websocket_user(token)
    if not user:
        await websocket.close(code=1008, reason="Invalid authentication token")
        return
    
    user_id = str(user.id)
    await manager.connect(websocket, user_id)
    
    try:
        while True:
            data = await websocket.receive_text()
            
            try:
                message_data = json.loads(data)
                message_type = message_data.get("type")
                
                # Handle different message types
                if message_type == "subscribe_channel":
                    # Subscribe to a channel for real-time updates
                    channel_id = message_data.get("channel_id")
                    if channel_id:
                        await manager.subscribe_to_channel(websocket, channel_id, user_id)
                
                elif message_type == "subscribe_server":
                    # Subscribe to a server for real-time updates
                    server_id = message_data.get("server_id")
                    if server_id:
                        await manager.subscribe_to_server(websocket, server_id, user_id)
                
                elif message_type == "subscribe_dm":
                    # Subscribe to a DM channel
                    dm_channel_id = message_data.get("dm_channel_id")
                    if dm_channel_id:
                        await manager.subscribe_to_dm(websocket, dm_channel_id, user_id)
                
                elif message_type == "channel_message":
                    # Broadcast message to channel
                    channel_id = message_data.get("channel_id")
                    if channel_id:
                        broadcast_message = {
                            "type": "channel_message",
                            "content": message_data.get("content", ""),
                            "author_id": user_id,
                            "author_username": user.username,
                            "author_avatar": user.avatar_url,
                            "channel_id": channel_id,
                            "timestamp": datetime.utcnow().isoformat()
                        }
                        await manager.broadcast_to_channel(channel_id, broadcast_message)
                
                elif message_type == "dm_message":
                    # Broadcast DM message
                    dm_channel_id = message_data.get("dm_channel_id")
                    if dm_channel_id:
                        broadcast_message = {
                            "type": "dm_message",
                            "content": message_data.get("content", ""),
                            "author_id": user_id,
                            "author_username": user.username,
                            "author_avatar": user.avatar_url,
                            "dm_channel_id": dm_channel_id,
                            "timestamp": datetime.utcnow().isoformat()
                        }
                        await manager.broadcast_to_dm(dm_channel_id, broadcast_message)
                
                elif message_type == "typing":
                    # Broadcast typing indicator
                    channel_id = message_data.get("channel_id")
                    dm_channel_id = message_data.get("dm_channel_id")
                    
                    typing_message = {
                        "type": "typing",
                        "user_id": user_id,
                        "username": user.username,
                        "timestamp": datetime.utcnow().isoformat()
                    }
                    
                    if channel_id:
                        typing_message["channel_id"] = channel_id
                        await manager.broadcast_to_channel(channel_id, typing_message, exclude_user=user_id)
                    elif dm_channel_id:
                        typing_message["dm_channel_id"] = dm_channel_id
                        await manager.broadcast_to_dm(dm_channel_id, typing_message, exclude_user=user_id)
                
                elif message_type == "status_change":
                    # Update user status
                    new_status = message_data.get("status", "online")
                    if new_status in ["online", "offline", "idle", "dnd"]:
                        db = get_database()
                        await db.users.update_one(
                            {"_id": ObjectId(user_id)},
                            {"$set": {"status": new_status}}
                        )
                        await manager.broadcast_user_status(user_id, new_status)
            
            except json.JSONDecodeError:
                pass
    
    except WebSocketDisconnect:
        manager.disconnect(websocket, user_id)
        await manager.set_user_offline(user_id)


# Helper function to broadcast events from HTTP routes
async def broadcast_server_event(server_id: str, event_type: str, data: dict):
    """Broadcast server-wide events (channel created, role created, etc.)"""
    message = {
        "type": event_type,
        "server_id": server_id,
        "data": data,
        "timestamp": datetime.utcnow().isoformat()
    }
    await manager.broadcast_to_server(server_id, message)


async def broadcast_channel_event(channel_id: str, event_type: str, data: dict):
    """Broadcast channel events"""
    message = {
        "type": event_type,
        "channel_id": channel_id,
        "data": data,
        "timestamp": datetime.utcnow().isoformat()
    }
    await manager.broadcast_to_channel(channel_id, message)
