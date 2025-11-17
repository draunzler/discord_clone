import { apiClient } from "@/lib/api-client";
import type {
  Message,
  MessagesListResponse,
  CreateMessageData,
} from "@/lib/types";

export const messageService = {
  async getMessages(
    channelId: string,
    cursor?: string,
    limit: number = 50
  ): Promise<MessagesListResponse> {
    const params = new URLSearchParams({ limit: limit.toString() });
    if (cursor) params.append("cursor", cursor);
    return apiClient.get<MessagesListResponse>(
      `/api/channels/${channelId}/messages?${params}`
    );
  },

  async sendMessage(
    channelId: string,
    data: CreateMessageData
  ): Promise<Message> {
    return apiClient.post<Message>(`/api/channels/${channelId}/messages`, data);
  },

  async updateMessage(
    messageId: string,
    content: string
  ): Promise<Message> {
    return apiClient.patch<Message>(`/api/messages/${messageId}`, { content });
  },

  async deleteMessage(messageId: string): Promise<void> {
    return apiClient.delete<void>(`/api/messages/${messageId}`);
  },
};

