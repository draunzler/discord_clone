from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime

class CategoryCreate(BaseModel):
    name: str = Field(..., title="Category Name", max_length=100)

class CategoryResponse(BaseModel):
    id: str = Field(..., title="Category ID")
    name: str = Field(..., title="Category Name")
    server_id: str = Field(..., title="Server ID")
    created_at: Optional[datetime] = Field(None, title="Creation Timestamp")