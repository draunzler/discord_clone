"use client";

import { useState } from "react";
import { Hash, Volume2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface CreateChannelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreateChannel: (name: string, type: "text" | "voice") => void;
  defaultType?: "text" | "voice";
}

export function CreateChannelDialog({
  open,
  onOpenChange,
  onCreateChannel,
  defaultType = "text",
}: CreateChannelDialogProps) {
  const [channelName, setChannelName] = useState("");
  const [channelType, setChannelType] = useState<"text" | "voice">(defaultType);

  const handleCreate = () => {
    if (channelName.trim()) {
      onCreateChannel(channelName.trim(), channelType);
      setChannelName("");
      setChannelType("text");
      onOpenChange(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleCreate();
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Create Channel</DialogTitle>
          <DialogDescription>
            Create a new channel for your server. Text channels are for messages, voice channels support both audio and video.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-6 py-4">
          {/* Channel Type Selection */}
          <div className="space-y-3">
            <Label className="text-sm font-semibold uppercase text-muted-foreground">
              Channel Type
            </Label>
            <div className="grid grid-cols-2 gap-4">
              <button
                type="button"
                onClick={() => setChannelType("text")}
                className={`flex flex-col items-center gap-3 p-6 rounded-lg border-2 transition-colors ${
                  channelType === "text"
                    ? "border-primary bg-primary/10"
                    : "border-border hover:border-muted-foreground"
                }`}
              >
                <Hash className="w-10 h-10 text-muted-foreground" />
                <div className="text-center">
                  <div className="text-sm font-semibold mb-1">Text</div>
                  <div className="text-xs text-muted-foreground">Send messages, images, and files</div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setChannelType("voice")}
                className={`flex flex-col items-center gap-3 p-6 rounded-lg border-2 transition-colors ${
                  channelType === "voice"
                    ? "border-primary bg-primary/10"
                    : "border-border hover:border-muted-foreground"
                }`}
              >
                <Volume2 className="w-10 h-10 text-muted-foreground" />
                <div className="text-center">
                  <div className="text-sm font-semibold mb-1">Voice</div>
                  <div className="text-xs text-muted-foreground">Talk with audio and video</div>
                </div>
              </button>
            </div>
          </div>

          {/* Channel Name Input */}
          <div className="space-y-2">
            <Label htmlFor="channel-name" className="text-sm font-semibold uppercase text-muted-foreground">
              Channel Name
            </Label>
            <Input
              id="channel-name"
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                channelType === "text"
                  ? "new-channel"
                  : "new-voice-channel"
              }
              className="bg-[#101218] border-border text-foreground"
              autoFocus
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={handleCreate} disabled={!channelName.trim()}>
            Create Channel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

