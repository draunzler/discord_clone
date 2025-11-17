"use client";

import { Users, Settings, LogOut } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/auth-context";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";

interface DMChannelWithUser {
  id: string;
  participants: string[];
  created_at: string;
  last_message_at?: string;
  recipient?: {
    id: string;
    username: string;
    avatar_url?: string;
  };
}

interface DMSidebarProps {
  onOpenUserSettings?: () => void;
  onOpenCalendar?: () => void;
}

export function DMSidebar({ onOpenUserSettings }: DMSidebarProps = {}) {
  const router = useRouter();
  const { user, logout } = useAuth();
  const [dmChannels, setDmChannels] = useState<DMChannelWithUser[]>([]);
  const [loadingDMs, setLoadingDMs] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(240);
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadDMChannels();
  }, []);

  // Resize functionality
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizing || !sidebarRef.current) return;

      const newWidth = e.clientX - sidebarRef.current.getBoundingClientRect().left;
      
      // Set min width to 200px and max width to 500px
      if (newWidth >= 200 && newWidth <= 500) {
        setSidebarWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    if (isResizing) {
      document.addEventListener("mousemove", handleMouseMove);
      document.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    }

    return () => {
      document.removeEventListener("mousemove", handleMouseMove);
      document.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing]);

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  };

  const loadDMChannels = async () => {
    try {
      setLoadingDMs(true);
      const channels = await api.getDMChannels();
      
      // Load recipient info for each DM channel
      const channelsWithUsers = await Promise.all(
        channels.map(async (channel) => {
          try {
            const recipient = await api.getDMRecipient(channel.id);
            return { ...channel, recipient };
          } catch (error) {
            console.error("Failed to load recipient:", error);
            return channel;
          }
        })
      );
      
      setDmChannels(channelsWithUsers);
    } catch (error) {
      console.error("Failed to load DM channels:", error);
      toast.error("Failed to load direct messages");
    } finally {
      setLoadingDMs(false);
    }
  };

  return (
    <div 
      ref={sidebarRef}
      style={{ width: `${sidebarWidth}px` }}
      className="bg-[#161921] flex flex-col relative"
    >
      <div className="h-12 px-4 flex items-center shadow-md border-b border-border">
        <h2 className="font-semibold text-foreground flex-1 truncate">Direct Messages</h2>
      </div>

      <div className="flex-1 overflow-y-auto pt-4">
        {/* Friends/Home button */}
        <Button
          variant="ghost"
          onClick={() => router.push("/channels/@me")}
          className="w-full justify-start px-2 mb-2 py-2 h-auto flex items-center text-muted-foreground hover:text-foreground hover:bg-[#101218] rounded transition-colors"
        >
          <Users className="w-5 h-5 mr-3" />
          <span className="text-sm font-medium">Friends</span>
        </Button>

        {/* DM Channels List */}
        <div className="px-2 mb-2">
          <h3 className="text-xs font-semibold text-muted-foreground mb-1">DIRECT MESSAGES</h3>
        </div>

        {loadingDMs ? (
          <div className="px-2 text-sm text-muted-foreground">Loading...</div>
        ) : dmChannels.length > 0 ? (
          <div className="space-y-0.5">
            {dmChannels.map((dmChannel) => (
              <Button
                variant="ghost"
                key={dmChannel.id}
                onClick={() => router.push(`/direct-messages/${dmChannel.id}`)}
                className="w-full justify-start px-2 py-2 h-auto flex items-center text-muted-foreground hover:text-foreground hover:bg-[#101218] rounded transition-colors"
              >
                <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-xs font-semibold mr-3">
                  {dmChannel.recipient?.username?.charAt(0).toUpperCase() || "?"}
                </div>
                <span className="text-sm flex-1 text-left truncate">
                  {dmChannel.recipient?.username || "Unknown User"}
                </span>
              </Button>
            ))}
          </div>
        ) : (
          <div className="px-2 text-sm text-muted-foreground">
            No direct messages yet
          </div>
        )}
      </div>

      {/* User panel */}
      <div className="h-[52px] bg-[#0c0e12] px-2 flex items-center">
        <div className="flex items-center flex-1 min-w-0">
          <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-xs font-semibold mr-2">
            {user?.username?.charAt(0).toUpperCase() || "U"}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-semibold text-foreground truncate">
              {user?.username || "Username"}
            </div>
            <div className="text-xs text-muted-foreground">online</div>
          </div>
        </div>
        <Settings 
          className="w-5 h-5 text-muted-foreground hover:text-foreground cursor-pointer transition-all duration-200 hover:rotate-[270deg] mr-2" 
          onClick={() => onOpenUserSettings?.()}
        />
        <Button
          variant="ghost"
          onClick={logout}
          className="text-muted-foreground hover:text-red-500 transition-colors h-auto p-1"
          title="Logout"
        >
          <LogOut className="w-5 h-5" />
        </Button>
      </div>

      {/* Resize handle */}
      <div
        onMouseDown={handleResizeStart}
        className={`absolute top-0 right-0 w-1 h-full cursor-col-resize hover:bg-primary/50 transition-colors ${
          isResizing ? "bg-primary" : ""
        }`}
        style={{ touchAction: "none" }}
      >
        <div className="absolute top-0 right-0 w-2 h-full -translate-x-1/2" />
      </div>
    </div>
  );
}

