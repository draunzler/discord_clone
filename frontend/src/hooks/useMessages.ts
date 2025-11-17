import { useState, useEffect, useCallback } from "react";
import { messageService } from "@/services";
import type { Message, CreateMessageData } from "@/lib/types";

export function useMessages(channelId: string | null) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | undefined>();

  const fetchMessages = useCallback(async (cursor?: string) => {
    if (!channelId) {
      setMessages([]);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);
      const response = await messageService.getMessages(channelId, cursor);
      
      if (cursor) {
        // Load more messages (prepend to existing)
        setMessages((prev) => [...response.messages, ...prev]);
      } else {
        // Initial load
        setMessages(response.messages);
      }
      
      setHasMore(response.has_more);
      setNextCursor(response.next_cursor);
    } catch (err: any) {
      setError(err.detail || "Failed to fetch messages");
    } finally {
      setIsLoading(false);
    }
  }, [channelId]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  const loadMore = async () => {
    if (hasMore && nextCursor && !isLoading) {
      await fetchMessages(nextCursor);
    }
  };

  const sendMessage = async (data: CreateMessageData) => {
    if (!channelId) throw new Error("No channel selected");
    
    try {
      const newMessage = await messageService.sendMessage(channelId, data);
      setMessages((prev) => [...prev, newMessage]);
      return newMessage;
    } catch (err: any) {
      throw new Error(err.detail || "Failed to send message");
    }
  };

  const addMessage = (message: Message) => {
    setMessages((prev) => [...prev, message]);
  };

  return {
    messages,
    isLoading,
    error,
    hasMore,
    sendMessage,
    loadMore,
    addMessage,
    refetch: fetchMessages,
  };
}

