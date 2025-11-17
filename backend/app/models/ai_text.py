from pydantic import BaseModel

class TextGenerationRequest(BaseModel):
    prompt: str
    serverContext: object | None = None
    channelContext: list[object] | None = None


class TextGenerationResponse(BaseModel):
    generated_text: str
    prompt: str