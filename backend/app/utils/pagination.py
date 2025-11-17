from typing import Optional, List, Dict, Any
from bson import ObjectId
from app.models.message import MessageInDB, MessageResponse


def get_cursor_filter(cursor: Optional[str] = None) -> Dict[str, Any]:
    """Create MongoDB filter for cursor-based pagination"""
    if cursor:
        try:
            cursor_id = ObjectId(cursor)
            return {"_id": {"$lt": cursor_id}}
        except:
            # Invalid cursor, ignore it
            pass
    return {}


def get_next_cursor(items: List[MessageInDB]) -> Optional[str]:
    """Get the next cursor from a list of items"""
    if items:
        return str(items[-1].id)
    return None


async def convert_messages_to_response(messages: List[Dict[str, Any]], db) -> List[MessageResponse]:
    """Convert MongoDB documents to MessageResponse objects with author information"""
    from bson import ObjectId
    
    response_messages = []
    
    # Get unique author IDs
    author_ids = list(set([msg["author_id"] for msg in messages if msg.get("author_id")]))
    
    # Fetch all authors in one query
    authors_cursor = db.users.find({"_id": {"$in": author_ids}})
    authors_dict = {}
    async for author in authors_cursor:
        authors_dict[str(author["_id"])] = {
            "username": author.get("username", "Unknown User"),
            "avatar_url": author.get("avatar_url")
        }
    
    for msg in messages:
        msg["id"] = str(msg["_id"])
        msg["channel_id"] = str(msg["channel_id"])
        author_id_str = str(msg["author_id"])
        msg["author_id"] = author_id_str
        
        # Add author information
        author_info = authors_dict.get(author_id_str, {"username": "Unknown User", "avatar_url": None})
        msg["author_username"] = author_info["username"]
        msg["author_avatar"] = author_info["avatar_url"]
        
        if msg.get("reply_to"):
            msg["reply_to"] = str(msg["reply_to"])
        response_messages.append(MessageResponse(**msg))
    return response_messages

