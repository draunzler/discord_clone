import { apiClient } from "@/lib/api-client";
import type {
  DirectMessage,
  DirectMessageChannel,
  CreateMessageData,
  User,
} from "@/lib/types";

export const dmService = {
  async getDMChannels(): Promise<DirectMessageChannel[]> {
    return apiClient.get<DirectMessageChannel[]>("/api/dm/channels");
  },

  async createDMChannel(userId: string): Promise<DirectMessageChannel> {
    return apiClient.post<DirectMessageChannel>(`/api/dm/channels/${userId}`);
  },

  async getDMMessages(
    dmChannelId: string,
    limit: number = 50,
    before?: string
  ): Promise<DirectMessage[]> {
    const params = new URLSearchParams({ limit: limit.toString() });
    if (before) params.append("before", before);
    return apiClient.get<DirectMessage[]>(
      `/api/dm/channels/${dmChannelId}/messages?${params}`
    );
  },

  async sendDMMessage(
    dmChannelId: string,
    data: CreateMessageData
  ): Promise<DirectMessage> {
    return apiClient.post<DirectMessage>(
      `/api/dm/channels/${dmChannelId}/messages`,
      data
    );
  },

  async getDMRecipient(dmChannelId: string): Promise<User> {
    return apiClient.get<User>(`/api/dm/channels/${dmChannelId}/recipient`);
  },
};

