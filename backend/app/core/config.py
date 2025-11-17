from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import Optional


class Settings(BaseSettings):
    # MongoDB
    mongo_uri: str = "mongodb://localhost:27017/chillchat"
    
    # JWT
    jwt_secret: str = "your-super-secret-jwt-key-change-this-in-production"
    access_token_expire_days: int = 90  # 3 months
    refresh_token_expire_days: int = 90  # 3 months
    
    # CORS
    frontend_url: str = "http://localhost:3000"
    
    # Environment
    environment: str = "development"
    
    # Google AI (for text generation, code snippets, etc)
    gemini_api_key: Optional[str] = None
    google_api_key: Optional[str] = None
    
    # Hugging Face (for image generation)
    hf_token: Optional[str] = None
    
    # Tenor API (for GIF search)
    tenor_api_key: Optional[str] = None
    
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()

