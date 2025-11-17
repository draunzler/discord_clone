import { apiClient } from "@/lib/api-client";
import type { Role, CreateRoleData, UpdateRoleData } from "@/lib/types";

export const roleService = {
  async getRoles(serverId: string): Promise<Role[]> {
    return apiClient.get<Role[]>(`/api/servers/${serverId}/roles`);
  },

  async createRole(serverId: string, data: CreateRoleData): Promise<Role> {
    return apiClient.post<Role>(`/api/servers/${serverId}/roles`, data);
  },

  async updateRole(
    serverId: string,
    roleId: string,
    data: UpdateRoleData
  ): Promise<Role> {
    return apiClient.patch<Role>(
      `/api/servers/${serverId}/roles/${roleId}`,
      data
    );
  },

  async deleteRole(serverId: string, roleId: string): Promise<void> {
    return apiClient.delete<void>(`/api/servers/${serverId}/roles/${roleId}`);
  },

  async assignRole(
    serverId: string,
    roleId: string,
    userId: string
  ): Promise<void> {
    return apiClient.post<void>(
      `/api/servers/${serverId}/roles/${roleId}/members/${userId}`
    );
  },

  async removeRole(
    serverId: string,
    roleId: string,
    userId: string
  ): Promise<void> {
    return apiClient.delete<void>(
      `/api/servers/${serverId}/roles/${roleId}/members/${userId}`
    );
  },
};

