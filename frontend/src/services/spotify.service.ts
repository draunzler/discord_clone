import { apiClient } from "@/lib/api-client";

export const spotifyService = {
  // OAuth and Status
  async getLoginUrl() {
    const response = await apiClient.get<{ auth_url: string }>("/api/spotify/login");
    return response;
  },

  async getStatus() {
    const response = await apiClient.get<{ connected: boolean; expires_at: string | null }>("/api/spotify/status");
    return response;
  },

  async disconnect() {
    const response = await apiClient.post<{ success: boolean }>("/api/spotify/disconnect");
    return response;
  },

  async refreshToken() {
    const response = await apiClient.post<{ success: boolean }>("/api/spotify/refresh");
    return response;
  },

  // Player Controls
  async getCurrentTrack() {
    const response = await apiClient.get("/api/spotify/current-track");
    return response;
  },

  async getPlaybackState() {
    const response = await apiClient.get("/api/spotify/player");
    return response;
  },

  async play(deviceId?: string, contextUri?: string, uris?: string[]) {
    const body: {
      device_id?: string;
      context_uri?: string;
      uris?: string[];
    } = {};
    
    if (deviceId) body.device_id = deviceId;
    if (contextUri) body.context_uri = contextUri;
    if (uris) body.uris = uris;

    const response = await apiClient.post<{ success: boolean }>("/api/spotify/play", body);
    return response;
  },

  async pause() {
    const response = await apiClient.post<{ success: boolean }>("/api/spotify/pause");
    return response;
  },

  async next() {
    const response = await apiClient.post<{ success: boolean }>("/api/spotify/next");
    return response;
  },

  async previous() {
    const response = await apiClient.post<{ success: boolean }>("/api/spotify/previous");
    return response;
  },

  async setVolume(volumePercent: number) {
    const response = await apiClient.post<{ success: boolean }>(`/api/spotify/volume?volume_percent=${volumePercent}`);
    return response;
  },

  // Playlists and Search
  async getPlaylists(limit: number = 20, offset: number = 0) {
    const response = await apiClient.get<{ items: any[] }>(`/api/spotify/playlists?limit=${limit}&offset=${offset}`);
    return response;
  },

  async search(query: string, type: string = "track,artist,album", limit: number = 20) {
    const encodedQuery = encodeURIComponent(query);
    const response = await apiClient.get<{ tracks?: { items: any[] }; artists?: { items: any[] }; albums?: { items: any[] } }>(`/api/spotify/search?q=${encodedQuery}&type=${type}&limit=${limit}`);
    return response;
  },
};

