import { apiClient } from "@/lib/api-client";
import type { Server, CreateServerData, UpdateServerData } from "@/lib/types";

export const serverService = {
  async getServers(): Promise<Server[]> {
    return apiClient.get<Server[]>("/api/servers/");
  },

  async getServer(serverId: string): Promise<Server> {
    return apiClient.get<Server>(`/api/servers/${serverId}`);
  },

  async createServer(data: CreateServerData): Promise<Server> {
    return apiClient.post<Server>("/api/servers/", data);
  },

  async updateServer(
    serverId: string,
    data: UpdateServerData
  ): Promise<Server> {
    return apiClient.patch<Server>(`/api/servers/${serverId}`, data);
  },

  async deleteServer(serverId: string): Promise<void> {
    return apiClient.delete<void>(`/api/servers/${serverId}`);
  },

  async leaveServer(serverId: string): Promise<void> {
    return apiClient.post<void>(`/api/servers/${serverId}/leave`);
  },

  async kickMember(serverId: string, userId: string): Promise<void> {
    return apiClient.delete<void>(
      `/api/servers/${serverId}/members/${userId}`
    );
  },

  async createCategory(
    serverId: string,
    data: { name: string }
  ): Promise<{ id: string; name: string }> {
    return apiClient.post<{ id: string; name: string }>(
      `/api/servers/${serverId}/categories`,
      data
    );
  },
};

