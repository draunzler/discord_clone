import { useState, useEffect } from "react";
import { channelService } from "@/services";
import type { Channel, CreateChannelData } from "@/lib/types";

export function useChannels(serverId: string | null) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Don't load server channels for @me (Direct Messages) or null
    if (!serverId || serverId === "@me") {
      setChannels([]);
      return;
    }

    const fetchChannels = async () => {
      try {
        setIsLoading(true);
        setError(null);
        const data = await channelService.getChannels(serverId);
        setChannels(data);
      } catch (err: any) {
        setError(err.detail || "Failed to fetch channels");
      } finally {
        setIsLoading(false);
      }
    };

    fetchChannels();
  }, [serverId]);

  const createChannel = async (data: CreateChannelData) => {
    if (!serverId || serverId === "@me") {
      throw new Error("Cannot create channels on Direct Messages");
    }
    
    try {
      const newChannel = await channelService.createChannel(serverId, data);
      setChannels((prev) => [...prev, newChannel]);
      return newChannel;
    } catch (err: any) {
      throw new Error(err.detail || "Failed to create channel");
    }
  };

  const deleteChannel = async (channelId: string) => {
    if (!serverId || serverId === "@me") {
      throw new Error("Cannot delete channels on Direct Messages");
    }

    try {
      await channelService.deleteChannel(serverId, channelId);
      setChannels((prev) => prev.filter((c) => c.id !== channelId));
    } catch (err: any) {
      throw new Error(err.detail || "Failed to delete channel");
    }
  };

  return {
    channels,
    isLoading,
    error,
    createChannel,
    deleteChannel,
  };
}

