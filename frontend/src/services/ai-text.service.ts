import { apiClient } from "@/lib/api-client";

export interface TextGenerationRequest {
  prompt: string;
  serverContext?: any;
  channelContext?: any;
}

export interface TextGenerationResponse {
  generated_text: string;
  prompt: string;
}

export const aiTextService = {
  async generateText(data: TextGenerationRequest): Promise<TextGenerationResponse> {
    return apiClient.post('/api/ai-text/generate', {
      prompt: data.prompt,
      serverContext: data.serverContext,
      channelContext: data.channelContext
    });
  }
};

