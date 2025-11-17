import { apiClient } from "@/lib/api-client";

export interface BuildRequest {
  prompt: string;
  server_id?: string;
}

export interface ServerSpec {
  name: string;
  icon?: string;
}

export interface RoleSpec {
  name: string;
  color: string;
  permissions: string[];
}

export interface ChannelSpec {
  name: string;
  type: "text" | "voice";
  category?: string;
  permissions_overrides?: Record<string, string[]>;
}

export interface CategorySpec {
  name: string;
  channels: ChannelSpec[];
  private?: boolean;
  allowed_roles?: string[];
}

export interface BuildResponse {
  server?: ServerSpec;
  roles: RoleSpec[];
  categories: CategorySpec[];
  channel?: ChannelSpec;
  build_type: "full_server" | "category" | "single_channel" | "roles";
}

export interface BuildExecutionResponse {
  success: boolean;
  message: string;
  created_server_id?: string;
  created_role_ids: string[];
  created_category_ids: string[];
  created_channel_ids: string[];
}

class BuildService {
  /**
   * Parse a natural language prompt into a structured build specification
   */
  async parseBuild(prompt: string, serverId?: string): Promise<BuildResponse> {
    const response = await apiClient.post<BuildResponse>("/api/build/parse", {
      prompt,
      server_id: serverId,
    });
    return response;
  }

  /**
   * Execute a build specification to create server structures
   */
  async executeBuild(buildSpec: BuildResponse, serverId?: string): Promise<BuildExecutionResponse> {
    const url = serverId 
      ? `/api/build/execute?server_id=${serverId}` 
      : "/api/build/execute";
    const response = await apiClient.post<BuildExecutionResponse>(url, buildSpec);
    return response;
  }

  /**
   * Parse and execute in one step
   */
  async buildFromPrompt(prompt: string, serverId?: string): Promise<BuildExecutionResponse> {
    const buildSpec = await this.parseBuild(prompt, serverId);
    return await this.executeBuild(buildSpec, serverId);
  }
}

export const buildService = new BuildService();

