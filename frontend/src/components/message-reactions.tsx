"use client";

import { api } from "@/lib/api";

interface MessageReactionsProps {
  message: any;
  channelId?: string;
  userId?: string;
}

export function MessageReactions({ message, channelId, userId }: MessageReactionsProps) {
  if (!message.reactions || message.reactions.length === 0) return null;

  const toggleReaction = async (emoji: string, hasReacted: boolean) => {
    try {
      if (!channelId) return;
      
      if (hasReacted) {
        await api.removeReaction(channelId, message.id, emoji);
      } else {
        await api.addReaction(channelId, message.id, emoji);
      }
    } catch (error) {
      console.error("Failed to toggle reaction:", error);
    }
  };

  return (
    <div className="flex flex-wrap gap-1 mt-2">
      {message.reactions.map((reaction: any) => {
        const hasReacted = reaction.users.includes(userId);
        return (
          <button
            key={reaction.emoji}
            onClick={() => toggleReaction(reaction.emoji, hasReacted)}
            className={`flex items-center gap-1 px-2 py-1 rounded border text-sm transition-colors ${
              hasReacted
                ? "bg-primary/20 border-primary text-primary"
                : "bg-[#0c0e12] border-border hover:border-primary/50"
            }`}
          >
            <span>{reaction.emoji}</span>
            <span className="text-xs">{reaction.users.length}</span>
          </button>
        );
      })}
    </div>
  );
}

