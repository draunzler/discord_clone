import { apiClient } from "@/lib/api-client";

export interface ImageGenerationRequest {
  prompt: string;
  number_of_images?: number;
  channel_id?: string;
  dm_channel_id?: string;
}

export interface ImageGenerationResponse {
  images: string[];  // Image URLs from database
  prompt: string;
  saved_image_ids: string[];
}

export interface GeneratedImage {
  id: string;
  prompt: string;
  image_url: string;
  user_id: string;
  channel_id?: string;
  dm_channel_id?: string;
  created_at: string;
  model: string;
}

export const imagenService = {
  async generateImages(data: ImageGenerationRequest): Promise<ImageGenerationResponse> {
    return apiClient.post('/api/imagen/generate', {
      prompt: data.prompt,
      number_of_images: data.number_of_images || 1,
      channel_id: data.channel_id,
      dm_channel_id: data.dm_channel_id
    });
  },

  async getUserHistory(limit: number = 50): Promise<GeneratedImage[]> {
    return apiClient.get(`/api/imagen/history?limit=${limit}`);
  },

  async getChannelImages(channelId: string, limit: number = 50): Promise<GeneratedImage[]> {
    return apiClient.get(`/api/imagen/channel/${channelId}?limit=${limit}`);
  }
};

