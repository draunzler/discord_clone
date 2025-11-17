import { useState, useEffect } from "react";
import { serverService } from "@/services";
import type { Server, CreateServerData } from "@/lib/types";

export function useServers() {
  const [servers, setServers] = useState<Server[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchServers = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const data = await serverService.getServers();
      setServers(data);
    } catch (err: any) {
      setError(err.detail || "Failed to fetch servers");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchServers();
  }, []);

  const createServer = async (data: CreateServerData) => {
    try {
      const newServer = await serverService.createServer(data);
      setServers((prev) => [...prev, newServer]);
      return newServer;
    } catch (err: any) {
      throw new Error(err.detail || "Failed to create server");
    }
  };

  const deleteServer = async (serverId: string) => {
    try {
      await serverService.deleteServer(serverId);
      setServers((prev) => prev.filter((s) => s.id !== serverId));
    } catch (err: any) {
      throw new Error(err.detail || "Failed to delete server");
    }
  };

  const leaveServer = async (serverId: string) => {
    try {
      await serverService.leaveServer(serverId);
      setServers((prev) => prev.filter((s) => s.id !== serverId));
    } catch (err: any) {
      throw new Error(err.detail || "Failed to leave server");
    }
  };

  return {
    servers,
    isLoading,
    error,
    createServer,
    deleteServer,
    leaveServer,
    refetch: fetchServers,
  };
}

