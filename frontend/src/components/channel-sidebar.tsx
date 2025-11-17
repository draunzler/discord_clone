"use client";

import { Hash, Volume2, Settings, Plus, ChevronDown, LogOut, UserPlus, Cog, FolderPlus } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useApp } from "@/contexts/app-context";
import { useAuth } from "@/contexts/auth-context";
import { useRouter, useParams } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { InviteDialog } from "@/components/invite-dialog";
import { CreateChannelDialog } from "@/components/create-channel-dialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { wsClient } from "@/lib/websocket";
import { serverService } from "@/services";

interface ChannelSidebarProps {
  onOpenSettings?: () => void;
  onOpenUserSettings?: () => void;
  onOpenCalendar?: () => void;
}

interface ChannelMentionCount {
  channel_id: string;
  channel_name: string;
  unread_mention_count: number;
  last_mention_at: string;
}

export function ChannelSidebar({ onOpenSettings, onOpenUserSettings }: ChannelSidebarProps = {}) {
  const router = useRouter();
  const params = useParams();
  const serverId = params?.serverId as string;
  const channelId = params?.channelId as string;
  
  const { user, logout } = useAuth();
  const { channels, loadChannels, currentServer, createChannel, deleteChannel } = useApp();
  
  const [showCreateChannelDialog, setShowCreateChannelDialog] = useState(false);
  const [createChannelDefaultType, setCreateChannelDefaultType] = useState<"text" | "voice">("text");
  const [showServerMenu, setShowServerMenu] = useState(false);
  const [showInviteDialog, setShowInviteDialog] = useState(false);
  const [showCreateCategoryDialog, setShowCreateCategoryDialog] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [sidebarWidth, setSidebarWidth] = useState(240); // Default width in pixels
  const [isResizing, setIsResizing] = useState(false);
  const [channelMentionCounts, setChannelMentionCounts] = useState<Map<string, number>>(new Map());
  const [draggedChannel, setDraggedChannel] = useState<any>(null);
  const [dragOverCategory, setDragOverCategory] = useState<string | null>(null);
  const serverMenuRef = useRef<HTMLDivElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (serverId && serverId !== "@me") {
      loadChannels(serverId);
      loadChannelMentionCounts();
    }
  }, [serverId]);

  useEffect(() => {
    // Listen for new mentions via WebSocket
    const handleNewMention = (data: any) => {
      console.log("Channel sidebar received mention event:", data);
      // Check if the mention is for the current server
      const mentionServerId = data.data?.server_id || data.server_id;
      if (mentionServerId === serverId) {
        loadChannelMentionCounts();
      }
    };

    wsClient.on("user_mentioned", handleNewMention);

    return () => {
      wsClient.off("user_mentioned", handleNewMention);
    };
  }, [serverId]);

  const loadChannelMentionCounts = async () => {
    if (!serverId || serverId === "@me") return;

    try {
      const mentions = await api.getChannelMentions(serverId) as ChannelMentionCount[];
      const countsMap = new Map<string, number>();
      mentions.forEach(mention => {
        countsMap.set(mention.channel_id, mention.unread_mention_count);
      });
      setChannelMentionCounts(countsMap);
    } catch (error) {
      console.error("Failed to load channel mention counts:", error);
    }
  };

  useEffect(() => {
    // Close server menu when clicking outside
    const handleClickOutside = (event: MouseEvent) => {
      if (serverMenuRef.current && !serverMenuRef.current.contains(event.target as Node)) {
        setShowServerMenu(false);
      }
    };

    if (showServerMenu) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showServerMenu]);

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

  const handleStartCreateChannel = (type: "text" | "voice") => {
    setCreateChannelDefaultType(type);
    setShowCreateChannelDialog(true);
  };

  const handleCreateChannel = async (name: string, type: "text" | "voice") => {
    try {
      await createChannel(serverId, name, type);
      toast.success(`Channel "${name}" created!`);
    } catch (error: any) {
      console.error("Failed to create channel:", error);
      toast.error(error.message || "Failed to create channel");
    }
  };

  const handleCreateCategory = async () => {
    if (!categoryName.trim() || !serverId) {
      toast.error("Please enter a category name");
      return;
    }

    try {
      const response = await serverService.createCategory(serverId, {
        name: categoryName,
      });

      toast.success(`Category "${response.name}" created!`);
      setShowCreateCategoryDialog(false);
      setCategoryName("");

      // Reload channels to reflect the new category
      loadChannels(serverId);
    } catch (error: any) {
      console.error("Failed to create category:", error);
      toast.error(error?.response?.data?.detail || "Failed to create category");
    }
  };

  const handleDragStart = (e: React.DragEvent, channel: any) => {
    setDraggedChannel(channel);
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/html", e.currentTarget.toString());
    
    // Add a subtle opacity effect
    if (e.currentTarget instanceof HTMLElement) {
      e.currentTarget.style.opacity = "0.5";
    }
  };

  const handleDragEnd = (e: React.DragEvent) => {
    if (e.currentTarget instanceof HTMLElement) {
      e.currentTarget.style.opacity = "1";
    }
    setDraggedChannel(null);
    setDragOverCategory(null);
  };

  const handleDragOver = (e: React.DragEvent, categoryName: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setDragOverCategory(categoryName);
  };

  const handleDragLeave = () => {
    setDragOverCategory(null);
  };

  const handleDrop = async (e: React.DragEvent, targetCategory: string) => {
    e.preventDefault();
    setDragOverCategory(null);

    if (!draggedChannel || !serverId) return;

    // Don't do anything if dropped in the same category
    if (draggedChannel.category === targetCategory || 
        (draggedChannel.category === null && targetCategory === "Uncategorized") ||
        (draggedChannel.category === undefined && targetCategory === "Uncategorized")) {
      setDraggedChannel(null);
      return;
    }

    try {
      // Update the channel's category
      const { channelService } = await import("@/services");
      await channelService.updateChannel(serverId, draggedChannel.id, {
        category: targetCategory === "Uncategorized" ? null : targetCategory
      });

      toast.success(`Moved "${draggedChannel.name}" to ${targetCategory}`);
      
      // Reload channels to reflect the change
      await loadChannels(serverId);
    } catch (error) {
      console.error("Failed to move channel:", error);
      toast.error("Failed to move channel");
    } finally {
      setDraggedChannel(null);
    }
  };

  const handleDropOutsideAccordion = async (e: React.DragEvent) => {
    e.preventDefault();
    setDragOverCategory(null);

    if (!draggedChannel || !serverId) return;

    // Check if the channel is already uncategorized
    if (!draggedChannel.category) {
      setDraggedChannel(null);
      return;
    }

    try {
      // Update the channel to remove its category
      const { channelService } = await import("@/services");
      await channelService.updateChannel(serverId, draggedChannel.id, {
        category: null,
      });

      toast.success(`Channel "${draggedChannel.name}" is now uncategorized`);

      // Reload channels to reflect the change
      await loadChannels(serverId);
    } catch (error) {
      console.error("Failed to uncategorize channel:", error);
      toast.error("Failed to uncategorize channel");
    } finally {
      setDraggedChannel(null);
    }
  };

  // Group channels by category
  const channelsByCategory = channels.reduce((acc, channel) => {
    const category = channel.category || "Uncategorized";
    if (!acc[category]) {
      acc[category] = [];
    }
    acc[category].push(channel);
    return acc;
  }, {} as Record<string, any[]>);

  // Separate uncategorized channels and sort other categories
  const uncategorizedChannels = channelsByCategory["Uncategorized"] || [];
  const categories = Object.keys(channelsByCategory)
    .filter(cat => cat !== "Uncategorized")
    .sort();

  return (
    <div
      ref={sidebarRef}
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDropOutsideAccordion}
      style={{ width: `${sidebarWidth}px` }}
      className="bg-[#161921] flex flex-col relative"
    >
      {/* Server header */}
      <div className="relative">
        <div
          onClick={() => setShowServerMenu(!showServerMenu)}
          className="h-12 px-4 flex items-center shadow-md border-b border-border cursor-pointer hover:bg-[#101218] transition-colors"
        >
          <h2 className="font-semibold text-foreground flex-1 truncate">
            {currentServer?.name || "Server"}
          </h2>
          <ChevronDown className="w-4 h-4 text-foreground" />
        </div>

        {/* Server menu dropdown */}
        {showServerMenu && (
          <div
            ref={serverMenuRef}
            className="absolute top-full left-0 right-0 mt-1 mx-2 bg-[#0c0e12] border border-border rounded-lg shadow-lg py-2 z-20"
          >
            <Button
              variant="ghost"
              onClick={() => {
                setShowServerMenu(false);
                onOpenSettings?.();
              }}
              className="w-full justify-start px-3 py-2 h-auto text-left text-sm text-foreground hover:bg-[#161921] transition-colors flex items-center"
            >
              <Cog className="w-4 h-4 mr-3 text-muted-foreground" />
              Server Settings
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setShowServerMenu(false);
                setShowCreateCategoryDialog(true);
              }}
              className="w-full justify-start px-3 py-2 h-auto text-left text-sm text-foreground hover:bg-[#161921] transition-colors flex items-center"
            >
              <FolderPlus className="w-4 h-4 mr-3 text-muted-foreground" />
              Create Category
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setShowServerMenu(false);
                setShowInviteDialog(true);
              }}
              className="w-full justify-start px-3 py-2 h-auto text-left text-sm text-foreground hover:bg-[#161921] transition-colors flex items-center"
            >
              <UserPlus className="w-4 h-4 mr-3 text-muted-foreground" />
              Invite Someone
            </Button>
          </div>
        )}
      </div>

      {/* Channels */}
      <div className="flex-1 overflow-y-auto pt-4">
        {/* Uncategorized Channels - Always at top, no category header */}
        {uncategorizedChannels.length > 0 && (
          <div 
            className={`space-y-0.5 px-2 pb-4 transition-colors rounded ${dragOverCategory === "Uncategorized" ? "bg-primary/10" : ""}`}
            onDragOver={(e) => handleDragOver(e, "Uncategorized")}
            onDragLeave={handleDragLeave}
            onDrop={(e) => handleDrop(e, "Uncategorized")}
          >
            {uncategorizedChannels.map((channel) => {
              const mentionCount = channelMentionCounts.get(channel.id) || 0;
              const ChannelIcon = channel.type === "text" ? Hash : Volume2;
              
              return (
                <Button
                  key={channel.id}
                  variant="ghost"
                  draggable
                  onDragStart={(e) => handleDragStart(e, channel)}
                  onDragEnd={handleDragEnd}
                  onClick={async () => {
                    router.push(`/channels/${serverId}/${channel.id}`);
                    // Mark mentions as read when clicking on a channel
                    if (mentionCount > 0) {
                      try {
                        await api.markChannelMentionsAsRead(channel.id);
                        loadChannelMentionCounts();
                      } catch (error) {
                        console.error("Failed to mark mentions as read:", error);
                      }
                    }
                  }}
                  style={{ cursor: "pointer"}}
                  className={`w-full justify-start px-2 py-1 h-auto text-muted-foreground hover:text-foreground hover:bg-[#101218] rounded transition-colors relative cursor-move ${channel.id === channelId ? 'bg-primary text-foreground' : ''}`}
                >
                  <ChannelIcon className="w-5 h-5 mr-1.5" />
                  <span className="text-sm flex-1 text-left truncate">{channel.name}</span>
                  {mentionCount > 0 && (
                    <Badge variant="destructive" className="ml-auto h-5 min-w-[20px] px-1.5">
                      {mentionCount > 9 ? '9+' : mentionCount}
                    </Badge>
                  )}
                </Button>
              );
            })}
          </div>
        )}

        {/* Categorized Channels */}
        <Accordion type="multiple" defaultValue={categories} className="space-y-2 w-full">
          {categories.map((categoryName) => {
            const categoryChannels = channelsByCategory[categoryName];

            return (
              <AccordionItem key={categoryName} value={categoryName} className="border-none w-full">
                <div className="flex items-center justify-between px-2 w-full">
                  <AccordionTrigger className="py-1 text-xs font-semibold text-muted-foreground hover:text-foreground hover:no-underline [&[data-state=open]>svg]:rotate-0 [&[data-state=closed]>svg]:-rotate-90 uppercase">
                    {categoryName}
                  </AccordionTrigger>
                  <div className="flex gap-1">
                    <Plus
                      className="w-4 h-4 text-muted-foreground hover:text-foreground cursor-pointer transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStartCreateChannel("text");
                      }}
                    />
                  </div>
                </div>
                <AccordionContent 
                  className={`space-y-0.5 px-2 pb-2 transition-colors rounded ${dragOverCategory === categoryName ? "bg-primary/10" : ""}`}
                  onDragOver={(e) => handleDragOver(e, categoryName)}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDrop(e, categoryName)}
                >
                  {categoryChannels.map((channel) => {
                    const mentionCount = channelMentionCounts.get(channel.id) || 0;
                    const ChannelIcon = channel.type === "text" ? Hash : Volume2;
                    
                    return (
                      <Button
                        key={channel.id}
                        variant="ghost"
                        draggable
                        onDragStart={(e) => handleDragStart(e, channel)}
                        onDragEnd={handleDragEnd}
                        onClick={async () => {
                          router.push(`/channels/${serverId}/${channel.id}`);
                          // Mark mentions as read when clicking on a channel
                          if (mentionCount > 0) {
                            try {
                              await api.markChannelMentionsAsRead(channel.id);
                              loadChannelMentionCounts();
                            } catch (error) {
                              console.error("Failed to mark mentions as read:", error);
                            }
                          }
                        }}
                        className={`w-full justify-start px-2 py-1 h-auto text-muted-foreground hover:text-foreground hover:bg-[#101218] rounded transition-colors relative cursor-move ${channel.id === channelId ? 'bg-primary text-foreground' : ''}`}
                      >
                        <ChannelIcon className="w-5 h-5 mr-1.5" />
                        <span className="text-sm flex-1 text-left truncate">{channel.name}</span>
                        {mentionCount > 0 && (
                          <Badge variant="destructive" className="ml-auto h-5 min-w-[20px] px-1.5">
                            {mentionCount > 9 ? '9+' : mentionCount}
                          </Badge>
                        )}
                      </Button>
                    );
                  })}
                </AccordionContent>
              </AccordionItem>
            );
          })}
        </Accordion>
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

      {/* Invite Dialog */}
      {currentServer && (
        <InviteDialog
          open={showInviteDialog}
          onOpenChange={setShowInviteDialog}
          serverId={currentServer.id}
          serverName={currentServer.name}
        />
      )}

      {/* Create Channel Dialog */}
      <CreateChannelDialog
        open={showCreateChannelDialog}
        onOpenChange={setShowCreateChannelDialog}
        onCreateChannel={handleCreateChannel}
        defaultType={createChannelDefaultType}
      />

      {/* Create Category Dialog */}
      <Dialog open={showCreateCategoryDialog} onOpenChange={setShowCreateCategoryDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Create Category</DialogTitle>
            <DialogDescription>
              Create a new category to organize your channels
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="category-name">Category Name</Label>
              <Input
                id="category-name"
                placeholder="e.g., General, Voice Channels, Staff"
                value={categoryName}
                onChange={(e) => setCategoryName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleCreateCategory()}
                autoFocus
              />
              <p className="text-xs text-muted-foreground">
                You can assign channels to this category when creating them
              </p>
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => {
                  setShowCreateCategoryDialog(false);
                  setCategoryName("");
                }}
                className="flex-1"
              >
                Cancel
              </Button>
              <Button
                onClick={handleCreateCategory}
                disabled={!categoryName.trim()}
                className="flex-1"
              >
                Create Category
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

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
