import { apiClient } from "@/lib/api-client";

export interface TenorGif {
  id: string;
  title: string;
  media_formats: {
    gif?: {
      url: string;
      dims: number[];
      size: number;
    };
    tinygif?: {
      url: string;
      dims: number[];
      size: number;
    };
  };
  content_description: string;
  itemurl: string;
}

export interface TenorSearchResponse {
  results: TenorGif[];
  next?: string;
}

export interface TenorSuggestionsResponse {
  results: string[];
}

export const tenorService = {
  async searchGifs(query: string, limit: number = 20, pos?: string): Promise<TenorSearchResponse> {
    const params = new URLSearchParams({
      q: query,
      limit: limit.toString(),
    });
    
    if (pos) {
      params.append('pos', pos);
    }
    
    return apiClient.get(`/api/tenor/search?${params.toString()}`);
  },

  async getTrendingGifs(limit: number = 20, pos?: string): Promise<TenorSearchResponse> {
    const params = new URLSearchParams({
      limit: limit.toString(),
    });
    
    if (pos) {
      params.append('pos', pos);
    }
    
    return apiClient.get(`/api/tenor/trending?${params.toString()}`);
  },

  async getSearchSuggestions(query: string, limit: number = 10): Promise<TenorSuggestionsResponse> {
    const params = new URLSearchParams({
      q: query,
      limit: limit.toString(),
    });
    
    return apiClient.get(`/api/tenor/suggestions?${params.toString()}`);
  }
};




