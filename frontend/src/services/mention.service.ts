import { apiClient } from "@/lib/api-client";
import type { Mention, ServerMentionSummary } from "@/lib/types";

export const mentionService = {
  /**
   * Get all servers where the user has unread mentions
   */
  async getServersWithMentions(): Promise<ServerMentionSummary[]> {
    return apiClient.get<ServerMentionSummary[]>("/api/servers/@me");
  },

  /**
   * Get all unread mentions for the current user
   */
  async getUnreadMentions(limit: number = 50): Promise<Mention[]> {
    return apiClient.get<Mention[]>(`/api/mentions/unread?limit=${limit}`);
  },

  /**
   * Mark a mention as read
   */
  async markAsRead(mentionId: string): Promise<void> {
    return apiClient.post<void>(`/api/mentions/${mentionId}/read`);
  },

  /**
   * Mark all mentions in a channel as read
   */
  async markChannelMentionsAsRead(channelId: string): Promise<void> {
    return apiClient.post<void>(`/api/mentions/channel/${channelId}/read-all`);
  },
};

