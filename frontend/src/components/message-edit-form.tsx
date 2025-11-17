"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { X } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

interface MessageEditFormProps {
  message: any;
  channelId?: string;
  onCancel: () => void;
  onSuccess: () => void;
}

export function MessageEditForm({ message, channelId, onCancel, onSuccess }: MessageEditFormProps) {
  const [editContent, setEditContent] = useState(message.content);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!editContent.trim()) {
      toast.error("Message cannot be empty");
      return;
    }

    try {
      setIsSubmitting(true);
      if (channelId) {
        await api.editMessage(channelId, message.id, editContent);
        toast.success("Message updated!");
        onSuccess();
      }
    } catch (error) {
      console.error("Failed to edit message:", error);
      toast.error("Failed to update message");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e as any);
    } else if (e.key === "Escape") {
      onCancel();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="w-full">
      <div className="bg-[#0c0e12] rounded p-2 border border-primary">
        <input
          type="text"
          value={editContent}
          onChange={(e) => setEditContent(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isSubmitting}
          autoFocus
          className="w-full bg-transparent text-foreground outline-none disabled:opacity-50"
        />
        <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
          <span>escape to <button type="button" onClick={onCancel} className="text-primary hover:underline">cancel</button> • enter to <button type="submit" disabled={isSubmitting} className="text-primary hover:underline">save</button></span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onCancel}
            disabled={isSubmitting}
            className="h-6 w-6 p-0"
          >
            <X className="w-3 h-3" />
          </Button>
        </div>
      </div>
    </form>
  );
}

