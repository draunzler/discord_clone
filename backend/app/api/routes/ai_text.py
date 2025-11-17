from fastapi import APIRouter, Depends, HTTPException, Request
from app.models.user import UserInDB
from app.models.ai_text import TextGenerationRequest, TextGenerationResponse
from app.utils.auth import get_current_user
from app.utils.rate_limiter import rate_limiter
from app.core.config import settings
import logging
from langchain.prompts import PromptTemplate
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain.chains import LLMChain

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/ai-text", tags=["ai-text"])

# Define the prompt template for Discord-like context
DISCORD_PROMPT_TEMPLATE = """You are a Discord-like AI assistant helping users in a specific context:
Server: {server_context}
Channel: {channel_context}

User's Request: {prompt}

Please provide a response that is appropriate for this Discord context. Keep in mind the server and channel you're responding in.

Response:"""

@router.post("/generate", response_model=TextGenerationResponse)
async def generate_text(
    request_data: TextGenerationRequest,
    request: Request,
    current_user: UserInDB = Depends(get_current_user)
):
    """Generate text using Google's Gemini API"""
    
    # Check rate limit
    rate_limiter.check_rate_limit(request, "ai_text_generate")
    
    # Validate API keys
    if not settings.gemini_api_key and not settings.google_api_key:
        raise HTTPException(
            status_code=503,
            detail="Text generation service is not configured. Please set GEMINI_API_KEY or GOOGLE_API_KEY."
        )
    
    # Validate prompt
    if not request_data.prompt or len(request_data.prompt.strip()) == 0:
        raise HTTPException(
            status_code=400,
            detail="Prompt cannot be empty"
        )
    
    if len(request_data.prompt) > 5000:
        raise HTTPException(
            status_code=400,
            detail="Prompt is too long (max 5000 characters)"
        )
    
    try:
        # Extract server and channel context from request body
        server_context = request_data.serverContext or "No specific server context"
        channel_context = request_data.channelContext or "No specific channel context"

        # Set up LangChain components
        api_key = settings.gemini_api_key or settings.google_api_key
        
        # Initialize the LLM
        llm = ChatGoogleGenerativeAI(
            model="gemini-2.5-flash",
            google_api_key=api_key,
            temperature=0.7
        )
        
        # Create prompt template
        prompt = PromptTemplate(
            template=DISCORD_PROMPT_TEMPLATE,
            input_variables=["server_context", "channel_context", "prompt"]
        )
        
        # Create the chain
        chain = LLMChain(llm=llm, prompt=prompt)
        
        # Run the chain with context
        response = chain.invoke({
            "server_context": server_context,
            "channel_context": channel_context,
            "prompt": request_data.prompt
        })
        
        # Extract generated text from chain response
        generated_text = response.get("text", "")
        
        if not generated_text:
            raise HTTPException(
                status_code=500,
                detail="Failed to generate text: No text content"
            )
        
        # Sanitize generated text to ensure backticks are used only for code blocks
        def sanitize_backticks(text: str) -> str:
            sanitized_lines = []
            in_code_block = False

            for line in text.splitlines():
                if line.strip().startswith("```"):
                    in_code_block = not in_code_block
                    sanitized_lines.append(line)
                elif "`" in line and not in_code_block:
                    sanitized_lines.append(line.replace("`", ""))  # Remove random backticks
                else:
                    sanitized_lines.append(line)

            return "\n".join(sanitized_lines)

        sanitized_text = sanitize_backticks(generated_text)

        return TextGenerationResponse(
            generated_text=sanitized_text,
            prompt=request_data.prompt,
            context={
                "server": server_context,
                "channels": channel_context
            }
        )
    
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to generate text: {str(e)}"
        )

