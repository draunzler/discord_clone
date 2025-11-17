from fastapi import APIRouter, Depends, HTTPException, Request
from app.models.build import (
    BuildRequest, 
    BuildResponse, 
    BuildExecutionResponse,
    ServerSpec,
    RoleSpec,
    CategorySpec,
    ChannelSpec,
    PermissionType
)
from app.models.user import UserInDB
from app.models.role import RolePermissions
from app.utils.auth import get_current_user
from app.utils.rate_limiter import rate_limiter
from app.db.mongo import get_database
from app.core.config import settings
from bson import ObjectId
from datetime import datetime
import logging
import json

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/build", tags=["build"])


def permission_enum_to_model(permissions: list[PermissionType]) -> RolePermissions:
    """Convert permission enums to RolePermissions model"""
    perm_dict = {
        "administrator": PermissionType.ADMINISTRATOR in permissions,
        "manage_server": PermissionType.MANAGE_SERVER in permissions,
        "manage_roles": PermissionType.MANAGE_ROLES in permissions,
        "manage_channels": PermissionType.MANAGE_CHANNELS in permissions,
        "manage_messages": PermissionType.MANAGE_MESSAGES in permissions,
        "manage_nicknames": PermissionType.MANAGE_NICKNAMES in permissions,
        "kick_members": PermissionType.KICK_MEMBERS in permissions,
        "ban_members": PermissionType.BAN_MEMBERS in permissions,
        "view_audit_log": PermissionType.VIEW_AUDIT_LOG in permissions,
        "invite_others": PermissionType.INVITE_OTHERS in permissions,
        "connect_vc": PermissionType.CONNECT_VC in permissions,
        "speak": PermissionType.SPEAK in permissions,
        "mute_members": PermissionType.MUTE_MEMBERS in permissions,
        "deafen_members": PermissionType.DEAFEN_MEMBERS in permissions,
        "move_members": PermissionType.MOVE_MEMBERS in permissions,
        "stream": PermissionType.STREAM in permissions,
        "send_messages": PermissionType.SEND_MESSAGES in permissions,
        "mention_everyone": PermissionType.MENTION_EVERYONE in permissions,
        "mention_roles": PermissionType.MENTION_ROLES in permissions,
        "embed_links": PermissionType.EMBED_LINKS in permissions,
        "attach_files": PermissionType.ATTACH_FILES in permissions,
        "use_external_emojis": PermissionType.USE_EXTERNAL_EMOJIS in permissions,
        "reactions_add": PermissionType.REACTIONS_ADD in permissions,
        "view_channel": PermissionType.VIEW_CHANNEL in permissions,
        "read_message_history": PermissionType.READ_MESSAGE_HISTORY in permissions,
    }
    return RolePermissions(**perm_dict)


async def parse_build_prompt(prompt: str, context: str = "new server", server_id: str = None) -> BuildResponse:
    """Parse natural language prompt into structured build specification using Gemini"""
    
    try:
        # Try to import langchain
        from langchain_google_genai import ChatGoogleGenerativeAI
        from langchain.output_parsers import PydanticOutputParser
        from langchain.prompts import PromptTemplate
    except ImportError:
        logger.warning("LangChain not installed. Using fallback parsing.")
        return await simple_parse_fallback(prompt, context)
    
    if not settings.gemini_api_key and not settings.google_api_key:
        logger.warning("No Gemini API key configured. Using fallback parsing.")
        return await simple_parse_fallback(prompt, context)
    
    try:
        # Initialize Gemini model
        api_key = settings.gemini_api_key or settings.google_api_key
        llm = ChatGoogleGenerativeAI(
            model="gemini-2.5-flash",
            google_api_key=api_key,
            temperature=0.1
        )
        
        # Setup parser
        parser = PydanticOutputParser(pydantic_object=BuildResponse)
        
        # Create prompt template
        context_hint = f"Context: Building in {context}"
        if server_id:
            context_hint += f" (server_id: {server_id})"
        
        template = """You are a Discord server builder assistant. Parse the user's request into a structured format.

User Request: {prompt}
{context}

{format_instructions}

Important guidelines:
- If user wants to create a new server: set build_type='full_server', include server, roles, and categories
- If user wants to add a category to existing server: set build_type='category', include only categories with channels
- If user wants to add a single channel: set build_type='single_channel', include channel and optional roles
- Use appropriate permission enums like ADMINISTRATOR, MANAGE_CHANNELS, SEND_MESSAGES, etc.
- For colors, use hex codes like #ff0000, #00ff00, etc.
- Channel names should be lowercase with hyphens (e.g., "music-chat", "voice-lounge")
- Always include appropriate channels in categories (at least 1-2 channels)

Examples:
1. Category: {{"build_type": "category", "categories": [{{"name": "Music", "channels": [{{"name": "music-chat", "type": "text"}}, {{"name": "karaoke", "type": "voice"}}]}}]}}
2. Single channel: {{"build_type": "single_channel", "channel": {{"name": "staff-room", "type": "text"}}, "roles": [{{"name": "Staff", "color": "#3498db", "permissions": ["MANAGE_MESSAGES"]}}]}}

Return ONLY valid JSON matching the BuildResponse schema."""

        prompt_template = PromptTemplate(
            template=template,
            input_variables=["prompt", "context"],
            partial_variables={"format_instructions": parser.get_format_instructions()}
        )
        
        # Generate
        chain = prompt_template | llm | parser
        result = chain.invoke({"prompt": prompt, "context": context_hint})
        
        logger.info(f"Successfully parsed build prompt: {result.build_type}")
        return result
        
    except Exception as e:
        logger.error(f"Error parsing with LangChain: {str(e)}")
        return await simple_parse_fallback(prompt, context)


async def simple_parse_fallback(prompt: str, context: str = "new server") -> BuildResponse:
    """Simple fallback parser when LangChain is not available"""
    prompt_lower = prompt.lower()
    
    # Detect build type based on keywords
    is_new_server = context == "new server" and any(word in prompt_lower for word in ["server", "guild", "community", "workspace"])
    
    if is_new_server:
        # Full server build
        server_name = "New Server"
        
        # Try to extract server name from prompt
        if "called" in prompt_lower:
            parts = prompt.split("called", 1)
            if len(parts) > 1:
                server_name = parts[1].strip().split()[0].strip('"\'')
        elif "named" in prompt_lower:
            parts = prompt.split("named", 1)
            if len(parts) > 1:
                server_name = parts[1].strip().split()[0].strip('"\'')
        
        return BuildResponse(
            build_type="full_server",
            server=ServerSpec(
                name=server_name,
                icon=None
            ),
            roles=[
                RoleSpec(name="Admin", color="#ff0000", permissions=[PermissionType.ADMINISTRATOR]),
                RoleSpec(name="Moderator", color="#00ff00", permissions=[
                    PermissionType.KICK_MEMBERS, 
                    PermissionType.BAN_MEMBERS, 
                    PermissionType.MANAGE_MESSAGES
                ]),
                RoleSpec(name="Member", color="#ffffff", permissions=[
                    PermissionType.SEND_MESSAGES, 
                    PermissionType.CONNECT_VC
                ]),
            ],
            categories=[
                CategorySpec(
                    name="General",
                    channels=[
                        ChannelSpec(name="general", type="text"),
                        ChannelSpec(name="announcements", type="text"),
                    ]
                ),
                CategorySpec(
                    name="Voice",
                    channels=[
                        ChannelSpec(name="General VC", type="voice"),
                        ChannelSpec(name="Gaming", type="voice"),
                    ]
                ),
            ]
        )
    elif "category" in prompt_lower or "channels" in prompt_lower:
        # Category build
        category_name = "New Category"
        channels = []
        
        # Try to extract category name
        for word in ["youtube", "music", "gaming", "study", "work", "staff"]:
            if word in prompt_lower:
                category_name = word.capitalize()
                break
        
        # Add appropriate channels based on category type
        if "youtube" in prompt_lower or "video" in prompt_lower:
            channels = [
                ChannelSpec(name="video-chat", type="text"),
                ChannelSpec(name="video-lounge", type="voice"),
            ]
        elif "music" in prompt_lower:
            channels = [
                ChannelSpec(name="music-chat", type="text"),
                ChannelSpec(name="karaoke", type="voice"),
            ]
        else:
            channels = [
                ChannelSpec(name=f"{category_name.lower()}-chat", type="text"),
                ChannelSpec(name=f"{category_name.lower()}-voice", type="voice"),
            ]
        
        return BuildResponse(
            build_type="category",
            categories=[
                CategorySpec(
                    name=category_name,
                    channels=channels
                )
            ]
        )
    else:
        # Single channel build
        channel_name = "new-channel"
        channel_type = "text"
        
        if "voice" in prompt_lower or "vc" in prompt_lower:
            channel_type = "voice"
            channel_name = "voice-chat"
        
        return BuildResponse(
            build_type="single_channel",
            channel=ChannelSpec(
                name=channel_name,
                type=channel_type
            )
        )


@router.post("/parse", response_model=BuildResponse)
async def parse_build(
    request_data: BuildRequest,
    request: Request,
    current_user: UserInDB = Depends(get_current_user)
):
    """Parse a natural language prompt into a structured build specification"""
    
    # Check rate limit
    rate_limiter.check_rate_limit(request, "build_parse")
    
    if not request_data.prompt or len(request_data.prompt.strip()) == 0:
        raise HTTPException(status_code=400, detail="Prompt cannot be empty")
    
    if len(request_data.prompt) > 2000:
        raise HTTPException(status_code=400, detail="Prompt is too long (max 2000 characters)")
    
    logger.info(f"Parsing build prompt from user {current_user.username}: {request_data.prompt[:100]}")
    
    # Determine context from prompt and server_id
    context = "existing server" if request_data.server_id else "new server"
    result = await parse_build_prompt(request_data.prompt, context, request_data.server_id)
    return result


@router.post("/execute", response_model=BuildExecutionResponse)
async def execute_build(
    build_spec: BuildResponse,
    server_id: str = None,
    current_user: UserInDB = Depends(get_current_user)
):
    """
    Execute a build specification to create server structures.
    """
    db = get_database()

    created_server_id = None
    created_role_ids = []
    created_category_ids = []
    created_channel_ids = []

    try:
        if build_spec.build_type == "full_server" and build_spec.server:
            # Create new server
            server_dict = {
                "name": build_spec.server.name,
                "owner_id": current_user.id,
                "members": [current_user.id],
                "icon_url": build_spec.server.icon,
                "member_roles": {},
                "created_at": datetime.utcnow()
            }

            server_result = await db.servers.insert_one(server_dict)
            created_server_id = str(server_result.inserted_id)
            server_object_id = server_result.inserted_id

            logger.info(f"Created server: {created_server_id}")

            # Create roles
            role_name_to_id = {}
            for role_spec in build_spec.roles:
                role_dict = {
                    "name": role_spec.name,
                    "color": role_spec.color,
                    "permissions": permission_enum_to_model(role_spec.permissions).model_dump(),
                    "position": len(created_role_ids),
                    "mentionable": True,
                    "server_id": server_object_id,
                    "created_at": datetime.utcnow()
                }

                role_result = await db.roles.insert_one(role_dict)
                role_id = str(role_result.inserted_id)
                created_role_ids.append(role_id)
                role_name_to_id[role_spec.name] = role_id

                logger.info(f"Created role: {role_spec.name}")

            # Create categories and channels
            for category_spec in build_spec.categories:
                # Create category document
                category_dict = {
                    "name": category_spec.name,
                    "server_id": server_object_id,
                    "created_at": datetime.utcnow()
                }

                category_result = await db.categories.insert_one(category_dict)
                category_id = category_result.inserted_id  # Use ObjectId directly
                created_category_ids.append(str(category_id))

                logger.info(f"Created category: {category_spec.name}")

                # Create channels with category ObjectId
                for channel_spec in category_spec.channels:
                    channel_dict = {
                        "name": channel_spec.name,
                        "server_id": server_object_id,
                        "type": channel_spec.type,
                        "category": category_id,  # Assign ObjectId directly
                        "created_at": datetime.utcnow()
                    }

                    channel_result = await db.channels.insert_one(channel_dict)
                    created_channel_ids.append(str(channel_result.inserted_id))

                    logger.info(f"Created channel: {channel_spec.name} in category: {category_spec.name}")

            return BuildExecutionResponse(
                success=True,
                message=f"Successfully created server '{build_spec.server.name}' with {len(created_role_ids)} roles, {len(created_category_ids)} categories, and {len(created_channel_ids)} channels",
                created_server_id=created_server_id,
                created_role_ids=created_role_ids,
                created_category_ids=created_category_ids,
                created_channel_ids=created_channel_ids
            )

        elif build_spec.build_type == "category":
            # Add category to existing server
            if not server_id:
                raise HTTPException(status_code=400, detail="server_id is required for category builds")

            # Verify server exists and user has permission
            try:
                server_object_id = ObjectId(server_id)
            except Exception:
                raise HTTPException(status_code=400, detail="Invalid server_id format")

            server = await db.servers.find_one({"_id": server_object_id})
            if not server:
                raise HTTPException(status_code=404, detail="Server not found")

            # Compare owner_id with current user id (both as ObjectId)
            server_owner_id = server.get("owner_id")
            current_user_object_id = ObjectId(current_user.id)

            if server_owner_id != current_user_object_id:
                raise HTTPException(status_code=403, detail="Only server owner can use /build")

            logger.info(f"User {current_user.username} verified as owner of server {server_id}")

            # Create categories and channels
            for category_spec in build_spec.categories:
                # Create category document
                category_dict = {
                    "name": category_spec.name,
                    "server_id": server_object_id,
                    "created_at": datetime.utcnow()
                }

                category_result = await db.categories.insert_one(category_dict)
                category_id = category_result.inserted_id  # Use ObjectId directly
                created_category_ids.append(str(category_id))

                logger.info(f"Created category: {category_spec.name}")

                # Create channels with category ObjectId
                for channel_spec in category_spec.channels:
                    channel_dict = {
                        "name": channel_spec.name,
                        "server_id": server_object_id,
                        "type": channel_spec.type,
                        "category": category_id,  # Assign ObjectId directly
                        "created_at": datetime.utcnow()
                    }

                    channel_result = await db.channels.insert_one(channel_dict)
                    created_channel_ids.append(str(channel_result.inserted_id))

                    logger.info(f"Created channel: {channel_spec.name} in category: {category_spec.name}")

            category_names = ", ".join([cat.name for cat in build_spec.categories])
            return BuildExecutionResponse(
                success=True,
                message=f"Successfully created categories '{category_names}' with {len(created_channel_ids)} channels",
                created_category_ids=created_category_ids,
                created_channel_ids=created_channel_ids
            )

        else:
            raise HTTPException(
                status_code=400, 
                detail=f"Unknown build type: {build_spec.build_type}"
            )

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Error executing build: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Failed to execute build: {str(e)}")
