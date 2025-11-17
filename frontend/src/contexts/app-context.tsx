"use client";

import { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { api } from "@/lib/api";
import { wsClient } from "@/lib/websocket";
import { toast } from "sonner";

interface CustomEmoji {
  id: string;
  name: string;
  url: string;
}

interface Server {
  id: string;
  name: string;
  owner_id: string;
  members: string[];
  member_roles: Record<string, string[]>;
  icon_url?: string;
  image_url?: string;
  custom_emojis?: CustomEmoji[];
  created_at: string;
}

interface Channel {
  id: string;
  name: string;
  type: "text" | "voice";
  server_id: string;
  category?: string;  // Category name this channel belongs to
  created_at: string;
}

interface Reaction {
  emoji: string;
  users: string[];
}

interface Message {
  id: string;
  content: string;
  author_id: string;
  author_username?: string;
  author_avatar?: string;
  channel_id: string;
  attachments: string[];
  created_at: string;
  edited_at?: string;
  reactions?: Reaction[];
  pinned?: boolean;
  reply_to?: string;
}

interface DMChannel {
  id: string;
  participants: string[];
  created_at: string;
  last_message_at?: string;
}

interface AppContextType {
  servers: Server[];
  currentServer: Server | null;
  channels: Channel[];
  currentChannel: Channel | null;
  currentDMChannel: string | null;
  messages: Message[];
  dmChannels: DMChannel[];
  isLoading: boolean;
  loadServers: () => Promise<void>;
  loadChannels: (serverId: string) => Promise<void>;
  loadMessages: (channelId: string) => Promise<void>;
  loadDMChannels: () => Promise<void>;
  loadDMMessages: (dmChannelId: string) => Promise<void>;
  sendMessage: (channelId: string, content: string, username?: string, avatar?: string, attachments?: string[], replyTo?: string) => Promise<void>;
  sendDMMessage: (dmChannelId: string, content: string, username?: string, avatar?: string, attachments?: string[], replyTo?: string) => Promise<void>;
  createServer: (name: string) => Promise<Server>;
  createChannel: (serverId: string, name: string, type: "text" | "voice") => Promise<Channel>;
  deleteChannel: (channelId: string) => Promise<void>;
  setCurrentServer: (server: Server | null) => void;
  setCurrentChannel: (channel: Channel | null) => void;
  setCurrentDMChannel: (dmChannelId: string | null) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [servers, setServers] = useState<Server[]>([]);
  const [currentServer, setCurrentServer] = useState<Server | null>(null);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [currentChannel, setCurrentChannel] = useState<Channel | null>(null);
  const [currentDMChannel, setCurrentDMChannel] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [dmChannels, setDMChannels] = useState<DMChannel[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Setup WebSocket listeners
  useEffect(() => {
    // Listen for new messages via WebSocket
    const handleNewMessage = (data: any) => {
      const messageData = data.data?.message;
      if (!messageData) return;

      const newMessage: Message = {
        id: messageData.id,
        content: messageData.content,
        author_id: messageData.author_id,
        author_username: messageData.author_username,
        author_avatar: messageData.author_avatar,
        channel_id: messageData.channel_id,
        attachments: messageData.attachments || [],
        created_at: messageData.created_at,
        edited_at: messageData.edited_at,
        reply_to: messageData.reply_to,
        reactions: messageData.reactions || [],
        pinned: messageData.pinned || false,
      };
      
      // Only add if viewing this channel
      if (currentChannel?.id === messageData.channel_id) {
        setMessages(prev => {
          // Avoid duplicates
          if (prev.some(m => m.id === newMessage.id)) return prev;
          return [...prev, newMessage];
        });
      }
    };

    // Listen for new DM messages via WebSocket
    const handleDMMessage = (data: any) => {
      const messageData = data.data?.message;
      if (!messageData) return;

      const newMessage: Message = {
        id: messageData.id,
        content: messageData.content,
        author_id: messageData.author_id,
        author_username: messageData.author_username,
        author_avatar: messageData.author_avatar,
        channel_id: messageData.dm_channel_id || messageData.channel_id,
        attachments: messageData.attachments || [],
        created_at: messageData.created_at,
        edited_at: messageData.edited_at,
        reply_to: messageData.reply_to,
        reactions: messageData.reactions || [],
        pinned: messageData.pinned || false,
      };
      
      // Only add if viewing this DM channel
      if (currentDMChannel === (messageData.dm_channel_id || messageData.channel_id)) {
        setMessages(prev => {
          // Avoid duplicates
          if (prev.some(m => m.id === newMessage.id)) return prev;
          return [...prev, newMessage];
        });
      }
    };

    const handleChannelCreated = (data: any) => {
      const channelData = data.data?.channel;
      if (!channelData) return;

      const newChannel: Channel = {
        id: channelData.id,
        name: channelData.name,
        type: channelData.type,
        server_id: channelData.server_id,
        created_at: channelData.created_at,
      };
      
      setChannels(prev => {
        // Avoid duplicates
        if (prev.some(c => c.id === newChannel.id)) return prev;
        return [...prev, newChannel];
      });
    };

    const handleChannelDeleted = (data: any) => {
      const channelId = data.data?.channel_id;
      if (!channelId) return;
      
      setChannels(prev => prev.filter(c => c.id !== channelId));
      
      // If viewing deleted channel, clear messages
      if (currentChannel?.id === channelId) {
        setCurrentChannel(null);
        setMessages([]);
      }
    };

    const handleUserStatus = (data: any) => {
      // Handle user online/offline status
      console.log("User status changed:", data);
      // You can update member lists or show status indicators here
    };

    const handleRoleEvent = (data: any) => {
      // Handle role created/updated/deleted/assigned/removed
      console.log("Role event:", data.type, data);
      // Refresh roles if you have a role management UI
    };

    const handleUserMentioned = (data: any) => {
      const mentionData = data.data;
      if (!mentionData) return;

      // Show toast notification
      if (mentionData.is_dm) {
        toast.info(`${mentionData.mentioner_username} mentioned you in a DM`, {
          description: mentionData.content.substring(0, 100),
          duration: 5000,
        });
      } else {
        toast.info(`${mentionData.mentioner_username} mentioned you in ${mentionData.server_name}`, {
          description: mentionData.content.substring(0, 100),
          duration: 5000,
        });
      }
    };

    // Register all handlers
    // Listen for message reactions
    const handleReactionAdded = (data: any) => {
      const { message_id, reactions } = data.data || {};
      if (!message_id || !reactions) return;

      setMessages(prev => prev.map(msg => 
        msg.id === message_id ? { ...msg, reactions } : msg
      ));
    };

    const handleReactionRemoved = (data: any) => {
      const { message_id, reactions } = data.data || {};
      if (!message_id || !reactions) return;

      setMessages(prev => prev.map(msg => 
        msg.id === message_id ? { ...msg, reactions } : msg
      ));
    };

    // Listen for message updates
    const handleMessageUpdated = (data: any) => {
      const messageData = data.data?.message;
      if (!messageData) return;

      setMessages(prev => prev.map(msg => 
        msg.id === messageData.id 
          ? { ...msg, content: messageData.content, edited_at: messageData.edited_at }
          : msg
      ));
    };

    // Listen for message deletes
    const handleMessageDeleted = (data: any) => {
      const { message_id } = data.data || {};
      if (!message_id) return;

      setMessages(prev => prev.filter(msg => msg.id !== message_id));
    };

    // Listen for message pins
    const handleMessagePinned = (data: any) => {
      const { message_id, pinned } = data.data || {};
      if (!message_id) return;

      setMessages(prev => prev.map(msg => 
        msg.id === message_id ? { ...msg, pinned } : msg
      ));
    };

    wsClient.on("new_message", handleNewMessage);
    wsClient.on("new_dm_message", handleDMMessage);
    wsClient.on("reaction_added", handleReactionAdded);
    wsClient.on("reaction_removed", handleReactionRemoved);
    wsClient.on("message_updated", handleMessageUpdated);
    wsClient.on("message_deleted", handleMessageDeleted);
    wsClient.on("message_pinned", handleMessagePinned);
    wsClient.on("message_unpinned", handleMessagePinned);
    wsClient.on("channel_created", handleChannelCreated);
    wsClient.on("channel_deleted", handleChannelDeleted);
    wsClient.on("user_status", handleUserStatus);
    wsClient.on("user_mentioned", handleUserMentioned);
    wsClient.on("role_created", handleRoleEvent);
    wsClient.on("role_updated", handleRoleEvent);
    wsClient.on("role_deleted", handleRoleEvent);
    wsClient.on("role_assigned", handleRoleEvent);
    wsClient.on("role_removed", handleRoleEvent);

    return () => {
      wsClient.off("new_message", handleNewMessage);
      wsClient.off("new_dm_message", handleDMMessage);
      wsClient.off("reaction_added", handleReactionAdded);
      wsClient.off("reaction_removed", handleReactionRemoved);
      wsClient.off("message_updated", handleMessageUpdated);
      wsClient.off("message_deleted", handleMessageDeleted);
      wsClient.off("message_pinned", handleMessagePinned);
      wsClient.off("message_unpinned", handleMessagePinned);
      wsClient.off("channel_created", handleChannelCreated);
      wsClient.off("channel_deleted", handleChannelDeleted);
      wsClient.off("user_status", handleUserStatus);
      wsClient.off("user_mentioned", handleUserMentioned);
      wsClient.off("role_created", handleRoleEvent);
      wsClient.off("role_updated", handleRoleEvent);
      wsClient.off("role_deleted", handleRoleEvent);
      wsClient.off("role_assigned", handleRoleEvent);
      wsClient.off("role_removed", handleRoleEvent);
    };
  }, [currentChannel, currentDMChannel]);

  const loadServers = async () => {
    try {
      setIsLoading(true);
      const data: any = await api.getServers();
      setServers(data as Server[]);
    } catch (error) {
      console.error("Failed to load servers:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadChannels = async (serverId: string) => {
    // Don't load server channels for @me (Direct Messages)
    if (!serverId || serverId === "@me") {
      setChannels([]);
      return;
    }

    try {
      setIsLoading(true);
      const data = await api.getChannels(serverId);
      setChannels(data);
      
      // Subscribe to server updates via WebSocket
      if (wsClient.isConnected()) {
        wsClient.subscribeToServer(serverId);
      }
    } catch (error) {
      console.error("Failed to load channels:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadMessages = async (channelId: string) => {
    try {
      setIsLoading(true);
      const data: any = await api.getMessages(channelId);
      // Handle both array and object with messages property
      const messagesArray = Array.isArray(data) ? data : (data.messages || []);
      setMessages(messagesArray);
      
      // Subscribe to channel updates via WebSocket
      if (wsClient.isConnected()) {
        wsClient.subscribeToChannel(channelId);
      }
    } catch (error) {
      console.error("Failed to load messages:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadDMChannels = async () => {
    try {
      setIsLoading(true);
      const data = await api.getDMChannels();
      setDMChannels(data);
    } catch (error) {
      console.error("Failed to load DM channels:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const loadDMMessages = async (dmChannelId: string) => {
    try {
      setIsLoading(true);
      const data = await api.getDMMessages(dmChannelId);
      // Ensure data is an array and convert DM messages to Message format
      const messagesArray = Array.isArray(data) ? data.map((dm: any) => ({
        ...dm,
        channel_id: dm.dm_channel_id || dmChannelId,
      })) : [];
      setMessages(messagesArray);
      
      // Subscribe to DM channel via WebSocket
      if (wsClient.isConnected()) {
        wsClient.subscribeToDM(dmChannelId);
      }
    } catch (error) {
      console.error("Failed to load DM messages:", error);
    } finally {
      setIsLoading(false);
    }
  };

  const sendMessage = async (channelId: string, content: string, username?: string, avatar?: string, attachments: string[] = [], replyTo?: string) => {
    try {
      const response: any = await api.sendMessage(channelId, content, attachments, replyTo);
      
      // Add the message immediately (optimistic update)
      const newMessage: Message = {
        id: response.id,
        content: response.content,
        channel_id: response.channel_id,
        author_id: response.author_id,
        author_username: username || "You",
        author_avatar: avatar,
        attachments: response.attachments || [],
        created_at: response.created_at,
        edited_at: response.edited_at,
        reply_to: response.reply_to,
        reactions: response.reactions || [],
        pinned: response.pinned || false,
      };
      
      setMessages(prev => {
        // Avoid duplicates
        if (prev.some(m => m.id === newMessage.id)) return prev;
        return [...prev, newMessage];
      });
    } catch (error) {
      console.error("Failed to send message:", error);
      throw error;
    }
  };

  const sendDMMessage = async (dmChannelId: string, content: string, username?: string, avatar?: string, attachments: string[] = [], replyTo?: string) => {
    try {
      const response: any = await api.sendDMMessage(dmChannelId, content, attachments, replyTo);
      
      // Add the message immediately (optimistic update)
      const newMessage: Message = {
        id: response.id,
        content: response.content,
        channel_id: dmChannelId,
        author_id: response.author_id,
        author_username: username || "You",
        author_avatar: avatar,
        attachments: response.attachments || [],
        created_at: response.created_at,
        reply_to: response.reply_to,
        reactions: response.reactions || [],
        pinned: response.pinned || false,
      };
      
      setMessages(prev => {
        // Avoid duplicates
        if (prev.some(m => m.id === newMessage.id)) return prev;
        return [...prev, newMessage];
      });
    } catch (error) {
      console.error("Failed to send DM message:", error);
      throw error;
    }
  };

  const createServer = async (name: string) => {
    try {
      const server: any = await api.createServer(name);
      setServers(prev => [...prev, server as Server]);
      return server as Server;
    } catch (error) {
      console.error("Failed to create server:", error);
      throw error;
    }
  };

  const createChannel = async (serverId: string, name: string, type: "text" | "voice" = "text") => {
    // Can't create channels on @me (Direct Messages)
    if (!serverId || serverId === "@me") {
      throw new Error("Cannot create channels on Direct Messages");
    }

    try {
      const channel = await api.createChannel(serverId, name, type);
      setChannels(prev => [...prev, channel]);
      return channel;
    } catch (error) {
      console.error("Failed to create channel:", error);
      throw error;
    }
  };

  const deleteChannel = async (channelId: string) => {
    try {
      // Find the channel to get its server_id
      const channel = channels.find(c => c.id === channelId);
      if (!channel) return;
      
      await api.deleteChannel(channel.server_id, channelId);
      // WebSocket will handle removing the channel from the list
    } catch (error) {
      console.error("Failed to delete channel:", error);
      throw error;
    }
  };

  return (
    <AppContext.Provider
      value={{
        servers,
        currentServer,
        channels,
        currentChannel,
        currentDMChannel,
        messages,
        dmChannels,
        isLoading,
        loadServers,
        loadChannels,
        loadMessages,
        loadDMChannels,
        loadDMMessages,
        sendMessage,
        sendDMMessage,
        createServer,
        createChannel,
        deleteChannel,
        setCurrentServer,
        setCurrentChannel,
        setCurrentDMChannel,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error("useApp must be used within an AppProvider");
  }
  return context;
}

