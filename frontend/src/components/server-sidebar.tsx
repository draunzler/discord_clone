"use client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Home } from "lucide-react";
import { useRouter } from "next/navigation";
import { useApp } from "@/contexts/app-context";
import { useEffect, useState } from "react";
import { CreateServerDialog } from "@/components/create-server-dialog";
import { MusicServiceSelector } from "@/components/music-service-selector";
import { api } from "@/lib/api";
import { wsClient } from "@/lib/websocket";

interface ServerMentionCount {
  server_id: string;
  server_name: string;
  unread_mention_count: number;
  last_mention_at: string;
}

export function ServerSidebar() {
  const router = useRouter();
  const { servers, loadServers, createServer } = useApp();
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [mentionCounts, setMentionCounts] = useState<Map<string, number>>(new Map());

  useEffect(() => {
    loadServers();
    loadMentionCounts();
  }, []);

  useEffect(() => {
    // Listen for new mentions via WebSocket
    const handleNewMention = (data: any) => {
      console.log("Server sidebar received mention event:", data);
      // Reload mention counts whenever a mention event is received
      loadMentionCounts();
    };

    wsClient.on("user_mentioned", handleNewMention);

    return () => {
      wsClient.off("user_mentioned", handleNewMention);
    };
  }, []);

  const loadMentionCounts = async () => {
    try {
      const mentions = await api.getServerMentions() as ServerMentionCount[];
      const countsMap = new Map<string, number>();
      mentions.forEach(mention => {
        countsMap.set(mention.server_id, mention.unread_mention_count);
      });
      setMentionCounts(countsMap);
    } catch (error) {
      console.error("Failed to load mention counts:", error);
    }
  };

  const handleCreateServer = async (serverName: string) => {
    try {
      const newServer = await createServer(serverName);
      router.push(`/channels/${newServer.id}`);
    } catch (error) {
      console.error("Failed to create server:", error);
      throw error;
    }
  };

  return (
    <div className="w-[72px] bg-[#101218] flex flex-col items-center py-3 space-y-2 overflow-y-auto">
      {/* Home/Direct Messages button */}
      <Button
        variant="ghost"
        onClick={() => router.push("/channels/@me")}
        className="w-12 h-12 rounded-full bg-card hover:bg-primary hover:rounded-2xl transition-all duration-200 flex items-center justify-center group server-icon"
      >
        <Home className="w-6 h-6 text-primary group-hover:text-white transition-colors" />
      </Button>

      {/* Separator */}
      <div className="w-8 h-[2px] bg-border rounded-full" />

      {/* Server list */}
      {servers.map((server) => {
        const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
        const iconUrl = server.icon_url?.startsWith('http') 
          ? server.icon_url 
          : server.icon_url 
            ? `${API_URL}${server.icon_url}` 
            : null;
        const mentionCount = mentionCounts.get(server.id) || 0;
        
        return (
          <div key={server.id} className="relative">
            <Button
              variant="ghost"
              onClick={() => router.push(`/channels/${server.id}`)}
              className="w-12 h-12 rounded-full bg-card p-0 hover:bg-primary hover:rounded-2xl transition-all duration-200 flex items-center justify-center font-semibold text-foreground group-hover:text-white server-icon group"
              title={server.name}
            >
              {iconUrl ? (
                <img src={iconUrl} alt={server.name} className="w-full h-full rounded-full object-cover" />
              ) : (
                <span className="group-hover:text-white">{server.name.charAt(0).toUpperCase()}</span>
              )}
            </Button>
            {/* Mention count badge */}
            {mentionCount > 0 && (
              <Badge 
                variant="destructive" 
                className="absolute -bottom-1 -right-1 h-5 min-w-[20px] px-1 flex items-center justify-center border-2 border-[#101218]"
              >
                {mentionCount > 9 ? '9+' : mentionCount}
              </Badge>
            )}
          </div>
        );
      })}

      {/* Music Services Selector */}
      <div className="flex-1" />
      <MusicServiceSelector />

      {/* Add server button */}
      <Button
        variant="ghost"
        onClick={() => setShowCreateDialog(true)}
        className="w-12 h-12 rounded-full bg-card hover:bg-green-600 hover:rounded-2xl transition-all duration-200 flex items-center justify-center group server-icon"
        title="Add a Server"
      >
        <Plus className="w-6 h-6 text-green-600 group-hover:text-white transition-colors" />
      </Button>

      {/* Create/Join Server Dialog */}
      <CreateServerDialog
        open={showCreateDialog}
        onOpenChange={setShowCreateDialog}
        onServerCreated={handleCreateServer}
      />
    </div>
  );
}
