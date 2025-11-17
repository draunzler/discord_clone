import { apiClient } from "@/lib/api-client";
import type { Friend, FriendRequest, SendFriendRequestData } from "@/lib/types";

export const friendService = {
  /**
   * Send a friend request to a user by username
   */
  async sendFriendRequest(data: SendFriendRequestData): Promise<FriendRequest> {
    return apiClient.post<FriendRequest>("/api/friends/requests", data);
  },

  /**
   * Get all pending friend requests (sent and received)
   */
  async getPendingRequests(): Promise<FriendRequest[]> {
    return apiClient.get<FriendRequest[]>("/api/friends/requests/pending");
  },

  /**
   * Accept a friend request
   */
  async acceptRequest(requestId: string): Promise<Friend> {
    return apiClient.post<Friend>(`/api/friends/requests/${requestId}/accept`);
  },

  /**
   * Decline a friend request
   */
  async declineRequest(requestId: string): Promise<void> {
    return apiClient.post<void>(`/api/friends/requests/${requestId}/decline`);
  },

  /**
   * Cancel a sent friend request
   */
  async cancelRequest(requestId: string): Promise<void> {
    return apiClient.delete<void>(`/api/friends/requests/${requestId}`);
  },

  /**
   * Get all friends
   */
  async getFriends(): Promise<Friend[]> {
    return apiClient.get<Friend[]>("/api/friends");
  },

  /**
   * Remove a friend
   */
  async removeFriend(friendId: string): Promise<void> {
    return apiClient.delete<void>(`/api/friends/${friendId}`);
  },
};

