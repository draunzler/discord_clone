import { apiClient } from "@/lib/api-client";

export const youtubeService = {
  async initiateLogin() {
    return apiClient.get<{ auth_url: string }>("/api/youtube/login");
  },

  async getStatus() {
    return apiClient.get<{ connected: boolean; expires_at: string | null }>("/api/youtube/status");
  },

  async disconnect() {
    return apiClient.post<{ success: boolean }>("/api/youtube/disconnect");
  },

  async search(query: string, type: string = "video", maxResults: number = 20) {
    return apiClient.get<{ items: any[] }>(`/api/youtube/search?q=${encodeURIComponent(query)}&type=${type}&max_results=${maxResults}`);
  },

  async getPlaylists(maxResults: number = 20) {
    return apiClient.get<{ items: any[] }>(`/api/youtube/playlists?max_results=${maxResults}`);
  },

  async getPlaylistItems(playlistId: string, maxResults: number = 50) {
    return apiClient.get<{ items: any[] }>(`/api/youtube/playlist/${playlistId}/items?max_results=${maxResults}`);
  },

  async getVideoDetails(videoId: string) {
    return apiClient.get<any>(`/api/youtube/video/${videoId}`);
  },

  async getLikedVideos(maxResults: number = 20) {
    return apiClient.get<{ items: any[] }>(`/api/youtube/liked-videos?max_results=${maxResults}`);
  },

  async getSubscriptions(maxResults: number = 20) {
    return apiClient.get<{ items: any[] }>(`/api/youtube/subscriptions?max_results=${maxResults}`);
  }
};

