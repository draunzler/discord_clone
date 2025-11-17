"use client";

import { Reply, Smile, Edit3, Trash2, MoreHorizontal, Pin, Copy, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { useState, useRef, useEffect } from "react";

interface MessageActionsProps {
  message: any;
  channelId?: string;
  isOwnMessage: boolean;
  onReply: (msg: any) => void;
  onEdit: (msg: any) => void;
}

export function MessageActions({ message, channelId, isOwnMessage, onReply, onEdit }: MessageActionsProps) {
  const [showReactionPicker, setShowReactionPicker] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const reactionPickerRef = useRef<HTMLDivElement>(null);
  const moreMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (reactionPickerRef.current && !reactionPickerRef.current.contains(event.target as Node)) {
        setShowReactionPicker(false);
      }
      if (moreMenuRef.current && !moreMenuRef.current.contains(event.target as Node)) {
        setShowMoreMenu(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleDelete = async () => {
    if (!confirm("Are you sure you want to delete this message?")) return;
    
    try {
      if (channelId) {
        await api.deleteMessage(channelId, message.id);
        toast.success("Message deleted!");
      }
    } catch (error) {
      console.error("Failed to delete message:", error);
      toast.error("Failed to delete message");
    }
  };

  const handleAddReaction = async (emoji: string) => {
    try {
      if (channelId) {
        await api.addReaction(channelId, message.id, emoji);
        toast.success("Reaction added!");
      }
      setShowReactionPicker(false);
    } catch (error) {
      console.error("Failed to add reaction:", error);
      toast.error("Failed to add reaction");
    }
  };

  const handlePin = async () => {
    try {
      if (channelId) {
        await api.pinMessage(channelId, message.id);
        toast.success("Message pinned!");
      }
      setShowMoreMenu(false);
    } catch (error: any) {
      console.error("Failed to pin message:", error);
      toast.error(error?.response?.data?.detail || "Failed to pin message");
    }
  };

  return (
    <div className="absolute top-0 right-4 hidden group-hover:flex items-center gap-1 bg-[#0c0e12] border border-border rounded shadow-lg p-1 z-10">
      {/* Reply */}
      <Button
        variant="ghost"
        size="sm"
        className="h-7 w-7 p-0 hover:bg-[#161921]"
        title="Reply"
        onClick={() => onReply(message)}
      >
        <Reply className="w-4 h-4 text-muted-foreground hover:text-foreground" />
      </Button>

      {/* React with Picker */}
      <div className="relative">
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0 hover:bg-[#161921]"
          title="React"
          onClick={() => setShowReactionPicker(!showReactionPicker)}
        >
          <Smile className="w-4 h-4 text-muted-foreground hover:text-foreground" />
        </Button>

        {showReactionPicker && (
          <div
            ref={reactionPickerRef}
            className="absolute top-full right-0 mt-1 bg-[#0c0e12] border border-border rounded-lg shadow-lg p-2 z-20 flex gap-1"
          >
            {['👍', '❤️', '😂', '😮', '😢', '👏', '🔥', '🎉'].map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => handleAddReaction(emoji)}
                className="text-xl hover:bg-[#161921] rounded p-1 transition-colors"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Edit (Own Messages Only) */}
      {isOwnMessage && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0 hover:bg-[#161921]"
          title="Edit"
          onClick={() => onEdit(message)}
        >
          <Edit3 className="w-4 h-4 text-muted-foreground hover:text-foreground" />
        </Button>
      )}

      {/* Delete (Own Messages Only) */}
      {isOwnMessage && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0 hover:bg-[#161921]"
          title="Delete"
          onClick={handleDelete}
        >
          <Trash2 className="w-4 h-4 text-red-500 hover:text-red-400" />
        </Button>
      )}

      {/* More Options */}
      <div className="relative">
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0 hover:bg-[#161921]"
          title="More"
          onClick={() => setShowMoreMenu(!showMoreMenu)}
        >
          <MoreHorizontal className="w-4 h-4 text-muted-foreground hover:text-foreground" />
        </Button>

        {showMoreMenu && (
          <div
            ref={moreMenuRef}
            className="absolute top-full right-0 mt-1 bg-[#0c0e12] border border-border rounded-lg shadow-lg py-2 z-20 min-w-[200px]"
          >
            <Button
              variant="ghost"
              className="w-full justify-start px-3 py-2 h-auto text-left text-sm hover:bg-[#161921]"
              onClick={() => {
                onReply(message);
                setShowMoreMenu(false);
              }}
            >
              <Reply className="w-4 h-4 mr-2" />
              Reply
            </Button>

            {isOwnMessage && (
              <>
                <Button
                  variant="ghost"
                  className="w-full justify-start px-3 py-2 h-auto text-left text-sm hover:bg-[#161921]"
                  onClick={() => {
                    onEdit(message);
                    setShowMoreMenu(false);
                  }}
                >
                  <Edit3 className="w-4 h-4 mr-2" />
                  Edit Message
                </Button>
                <Button
                  variant="ghost"
                  className="w-full justify-start px-3 py-2 h-auto text-left text-sm hover:bg-[#161921] text-red-500"
                  onClick={() => {
                    handleDelete();
                    setShowMoreMenu(false);
                  }}
                >
                  <Trash2 className="w-4 h-4 mr-2" />
                  Delete Message
                </Button>
              </>
            )}

            <div className="h-px bg-border my-1" />

            <Button
              variant="ghost"
              className="w-full justify-start px-3 py-2 h-auto text-left text-sm hover:bg-[#161921]"
              onClick={() => {
                setShowReactionPicker(true);
                setShowMoreMenu(false);
              }}
            >
              <Smile className="w-4 h-4 mr-2" />
              Add Reaction
            </Button>

            <Button
              variant="ghost"
              className="w-full justify-start px-3 py-2 h-auto text-left text-sm hover:bg-[#161921]"
              onClick={handlePin}
            >
              <Pin className="w-4 h-4 mr-2" />
              Pin Message
            </Button>

            <div className="h-px bg-border my-1" />

            <Button
              variant="ghost"
              className="w-full justify-start px-3 py-2 h-auto text-left text-sm hover:bg-[#161921]"
              onClick={() => {
                navigator.clipboard.writeText(message.id);
                toast.success("Message ID copied!");
                setShowMoreMenu(false);
              }}
            >
              <Copy className="w-4 h-4 mr-2" />
              Copy Message ID
            </Button>

            <Button
              variant="ghost"
              className="w-full justify-start px-3 py-2 h-auto text-left text-sm hover:bg-[#161921]"
              onClick={() => {
                navigator.clipboard.writeText(message.content);
                toast.success("Message text copied!");
                setShowMoreMenu(false);
              }}
            >
              <MessageSquare className="w-4 h-4 mr-2" />
              Copy Text
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

