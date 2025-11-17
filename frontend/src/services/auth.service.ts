import { apiClient } from "@/lib/api-client";
import type {
  LoginCredentials,
  RegisterCredentials,
  AuthResponse,
  User,
} from "@/lib/types";

export const authService = {
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>(
      "/api/auth/login",
      credentials
    );
    apiClient.setToken(response.access_token);
    return response;
  },

  async register(credentials: RegisterCredentials): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>(
      "/api/auth/register",
      credentials
    );
    apiClient.setToken(response.access_token);
    return response;
  },

  async refreshToken(refreshToken: string): Promise<AuthResponse> {
    const response = await apiClient.post<AuthResponse>("/api/auth/refresh", {
      refresh_token: refreshToken,
    });
    apiClient.setToken(response.access_token);
    return response;
  },

  async getCurrentUser(): Promise<User> {
    return apiClient.get<User>("/api/auth/me");
  },

  logout() {
    apiClient.clearToken();
  },
};

