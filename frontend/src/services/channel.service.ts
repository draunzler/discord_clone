import { apiClient } from "@/lib/api-client";
import type { Channel, CreateChannelData } from "@/lib/types";

export const channelService = {
  async getChannels(serverId: string): Promise<Channel[]> {
    return apiClient.get<Channel[]>(`/api/servers/${serverId}/channels`);
  },

  async getChannel(channelId: string): Promise<Channel> {
    return apiClient.get<Channel>(`/api/channels/${channelId}`);
  },

  async createChannel(
    serverId: string,
    data: CreateChannelData
  ): Promise<Channel> {
    return apiClient.post<Channel>(`/api/servers/${serverId}/channels`, data);
  },

  async updateChannel(
    serverId: string,
    channelId: string,
    data: { name?: string; category?: string | null }
  ): Promise<Channel> {
    return apiClient.patch<Channel>(`/api/servers/${serverId}/channels/${channelId}`, data);
  },

  async deleteChannel(serverId: string, channelId: string): Promise<void> {
    return apiClient.delete<void>(`/api/servers/${serverId}/channels/${channelId}`);
  },
};

