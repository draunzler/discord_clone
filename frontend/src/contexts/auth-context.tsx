"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { authService } from "@/services/auth.service";
import { apiClient } from "@/lib/api-client";
import { wsClient } from "@/lib/websocket";
import { useRouter } from "next/navigation";
import type { User, ApiError } from "@/lib/types";

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, username: string, password: string) => Promise<void>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const router = useRouter();

  useEffect(() => {
    // Check if user is already logged in
    const checkAuth = async () => {
      try {
        const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
        if (token) {
          apiClient.setToken(token);
          const userData = await authService.getCurrentUser();
          setUser(userData);
          
          // Connect WebSocket
          wsClient.connect(token);
        }
      } catch (error) {
        console.error("Auth check failed:", error);
        authService.logout();
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
  }, []);

  const login = async (email: string, password: string) => {
    try {
      const response = await authService.login({ email, password });
      const userData = await authService.getCurrentUser();
      setUser(userData);
      
      // Connect WebSocket
      wsClient.connect(response.access_token);
      
      router.push("/channels/@me");
    } catch (error) {
      const apiError = error as ApiError;
      throw new Error(apiError.detail || "Login failed");
    }
  };

  const register = async (email: string, username: string, password: string) => {
    try {
      const response = await authService.register({ email, username, password });
      const userData = await authService.getCurrentUser();
      setUser(userData);
      
      // Connect WebSocket
      wsClient.connect(response.access_token);
      
      router.push("/channels/@me");
    } catch (error) {
      const apiError = error as ApiError;
      throw new Error(apiError.detail || "Registration failed");
    }
  };

  const logout = () => {
    authService.logout();
    wsClient.disconnect();
    setUser(null);
    router.push("/login");
  };

  return (
    <AuthContext.Provider value={{ user, isLoading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

