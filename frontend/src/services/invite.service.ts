import { apiClient } from "@/lib/api-client";
import type { Invite, CreateInviteData, Server } from "@/lib/types";

export const inviteService = {
  async createInvite(
    serverId: string,
    data: CreateInviteData = {}
  ): Promise<Invite> {
    return apiClient.post<Invite>(`/api/servers/${serverId}/invites`, data);
  },

  async getInvites(serverId: string): Promise<Invite[]> {
    return apiClient.get<Invite[]>(`/api/servers/${serverId}/invites`);
  },

  async acceptInvite(inviteCode: string): Promise<Server> {
    return apiClient.post<Server>(`/api/invites/${inviteCode}/accept`);
  },

  async deleteInvite(inviteCode: string): Promise<void> {
    return apiClient.delete<void>(`/api/invites/${inviteCode}`);
  },
};

