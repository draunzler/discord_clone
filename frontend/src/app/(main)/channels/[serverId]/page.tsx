"use client";

import { Hash } from "lucide-react";
import { useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import { useApp } from "@/contexts/app-context";

export default function ServerPage() {
  const router = useRouter();
  const params = useParams();
  const serverId = params?.serverId as string;
  const { channels, loadChannels } = useApp();

  useEffect(() => {
    if (serverId && serverId !== "@me") {
      loadChannels(serverId);
    }
  }, [serverId]);

  useEffect(() => {
    // Redirect to first text channel if available
    if (channels.length > 0) {
      const firstTextChannel = channels.find(c => c.type === "text");
      if (firstTextChannel) {
        router.push(`/channels/${serverId}/${firstTextChannel.id}`);
      }
    }
  }, [channels, serverId, router]);

  return (
    <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground">
      <Hash className="w-20 h-20 mb-4" />
      <h2 className="text-2xl font-semibold mb-2">No Text Channels</h2>
      <p className="text-center max-w-md">
        You don't have access to any text channels, or there are none in this server.
      </p>
    </div>
  );
}

