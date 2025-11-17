"use client";

import { X, Reply } from "lucide-react";
import { Button } from "@/components/ui/button";

interface MessageReplyIndicatorProps {
  replyingTo: any;
  onCancel: () => void;
}

export function MessageReplyIndicator({ replyingTo, onCancel }: MessageReplyIndicatorProps) {
  if (!replyingTo) return null;

  return (
    <div className="mb-2 bg-[#0c0e12] rounded-lg p-3 border border-border flex items-center justify-between">
      <div className="flex items-center gap-2">
        <Reply className="w-4 h-4 text-primary" />
        <div>
          <p className="text-xs text-muted-foreground">Replying to</p>
          <p className="text-sm font-medium text-foreground">
            {replyingTo.author_username}
          </p>
        </div>
      </div>
      <Button
        variant="ghost"
        size="sm"
        onClick={onCancel}
        className="h-6 w-6 p-0"
      >
        <X className="w-4 h-4" />
      </Button>
    </div>
  );
}

