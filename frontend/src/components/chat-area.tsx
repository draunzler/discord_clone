"use client";

import { Hash, Smile, Plus, Upload, X, File, Eye, EyeOff, Pin, Reply, Calendar, Sparkles, Image as ImageIcon } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useApp } from "@/contexts/app-context";
import { useAuth } from "@/contexts/auth-context";
import { useCalendar } from "@/contexts/calendar-context";
import { wsClient } from "@/lib/websocket";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { MessageActions } from "@/components/message-actions";
import { MessageReactions } from "@/components/message-reactions";
import { MessageEditForm } from "@/components/message-edit-form";
import { MessageReplyIndicator } from "@/components/message-reply-indicator";
import { MessageContent } from "@/components/message-content";
import { VoiceChannel } from "@/components/voice-channel";
import { MarkdownInputHelper } from "@/components/markdown-input-helper";
import { AIImageGallery } from "@/components/ai-image-gallery";
import { SlashCommandMenu, ACTIVE_COMMANDS } from "@/components/slash-command-menu";
import { EnhancedEmojiPicker } from "@/components/enhanced-emoji-picker";
import { imagenService, aiTextService, buildService } from "@/services";
import { getHighestRoleColor, Role } from "@/lib/utils";
import { channel } from "diagnostics_channel";

interface ChatAreaProps {
  serverId?: string;
  channelId?: string;
  dmChannelId?: string;
}

interface FilePreview {
  file: File;
  url: string;
  isSpoiler: boolean;
}

interface Member {
  id: string;
  username: string;
  email: string;
  avatar_url?: string;
  status: string;
}

// Helper function to describe the build specification
function getBuildDescription(buildSpec: any): string {
  switch (buildSpec.build_type) {
    case "full_server":
      return `Full server "${buildSpec.server?.name}" with ${buildSpec.roles.length} roles and ${buildSpec.categories.length} categories`;
    case "category":
      return `Category "${buildSpec.categories[0]?.name}" with ${buildSpec.categories[0]?.channels.length} channels`;
    case "single_channel":
      return `Single channel "${buildSpec.channel?.name}"`;
    case "roles":
      return `${buildSpec.roles.length} roles`;
    default:
      return "Server structures";
  }
}

export function ChatArea({ serverId, channelId, dmChannelId }: ChatAreaProps) {
  const [message, setMessage] = useState("");
  const [dmRecipient, setDmRecipient] = useState<any>(null);
  const [showUploadMenu, setShowUploadMenu] = useState(false);
  const [uploadingFile, setUploadingFile] = useState(false);
  const [filePreview, setFilePreview] = useState<FilePreview | null>(null);
  const [typingUsers, setTypingUsers] = useState<Map<string, { username: string; timeout: NodeJS.Timeout }>>(new Map());
  const [members, setMembers] = useState<Member[]>([]);
  const [showMentionMenu, setShowMentionMenu] = useState(false);
  const [mentionFilter, setMentionFilter] = useState("");
  const [selectedMentionIndex, setSelectedMentionIndex] = useState(0);
  const [mentionStartPos, setMentionStartPos] = useState(0);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [replyingTo, setReplyingTo] = useState<any>(null);
  const [editingMessage, setEditingMessage] = useState<any>(null);
  const [editContent, setEditContent] = useState("");
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);
  const [showMarkdownPreview, setShowMarkdownPreview] = useState(false);
  const [generatingImages, setGeneratingImages] = useState(false);
  const [generatingText, setGeneratingText] = useState(false);
  const [showAIGallery, setShowAIGallery] = useState(false);
  const [showSlashCommands, setShowSlashCommands] = useState(false);
  const [selectedSlashCommandIndex, setSelectedSlashCommandIndex] = useState(0);
  const [serverRoles, setServerRoles] = useState<Role[]>([]);
  const [memberRoles, setMemberRoles] = useState<Record<string, string[]>>({});
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadMenuRef = useRef<HTMLDivElement>(null);
  const mentionMenuRef = useRef<HTMLDivElement>(null);
  const messageInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const { user } = useAuth();
  const { openCalendar } = useCalendar();
  const { 
    messages, 
    loadMessages, 
    loadDMMessages, 
    sendMessage, 
    sendDMMessage, 
    channels, 
    setCurrentChannel, 
    setCurrentDMChannel, 
    loadChannels,
    servers,
    currentServer
  } = useApp();

  const currentChannel = channels.find(c => c.id === channelId);
  const currentChannels = channels.filter(c => c.server_id === serverId);
  const serverContext = currentServer;
  const channelContext = currentChannels;

  useEffect(() => {
    if (channelId) {
      loadMessages(channelId);
      // Set current channel for WebSocket message routing
      const channel = channels.find(c => c.id === channelId);
      if (channel) {
        setCurrentChannel(channel);
      }
      // Subscribe to channel for real-time updates
      if (wsClient.isConnected()) {
        wsClient.subscribeToChannel(channelId);
      }
      // Load server members for mentions
      if (serverId) {
        loadServerMembers();
        loadServerRolesAndMemberRoles();
      }
    } else if (dmChannelId) {
      loadDMMessages(dmChannelId);
      loadDMRecipient(dmChannelId);
      // Clear current channel when in DM mode and set current DM channel
      setCurrentChannel(null);
      setCurrentDMChannel(dmChannelId);
      // Subscribe to DM for real-time updates
      if (wsClient.isConnected()) {
        wsClient.subscribeToDM(dmChannelId);
      }
    }

    // Clear typing users when switching channels
    setTypingUsers(new Map());
  }, [channelId, dmChannelId, channels]);

  const loadServerMembers = async () => {
    if (!serverId) return;
    try {
      const serverMembers = await api.getServerMembers(serverId);
      setMembers(serverMembers as Member[]);
    } catch (error) {
      console.error("Failed to load server members:", error);
    }
  };

  const loadDMRecipient = async (dmChannelId: string) => {
    try {
      const recipient = await api.getDMRecipient(dmChannelId);
      setDmRecipient(recipient);
    } catch (error) {
      console.error("Failed to load DM recipient:", error);
    }
  };

  const loadServerRolesAndMemberRoles = async () => {
    if (!serverId) return;
    
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      
      // Load roles
      const rolesResponse = await fetch(`${API_URL}/api/servers/${serverId}/roles`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      if (rolesResponse.ok) {
        const roles = await rolesResponse.json();
        setServerRoles(roles);
      }
      
      // Load server data to get member_roles mapping
      const serverResponse = await fetch(`${API_URL}/api/servers/${serverId}`, {
        headers: { Authorization: `Bearer ${localStorage.getItem("token")}` },
      });
      if (serverResponse.ok) {
        const server = await serverResponse.json();
        setMemberRoles(server.member_roles || {});
      }
    } catch (error) {
      console.error("Failed to load roles:", error);
    }
  };

  useEffect(() => {
    // Scroll to bottom when new messages arrive
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    // Close upload menu when clicking outside
    const handleClickOutside = (event: MouseEvent) => {
      if (uploadMenuRef.current && !uploadMenuRef.current.contains(event.target as Node)) {
        setShowUploadMenu(false);
      }
    };

    if (showUploadMenu) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showUploadMenu]);

  useEffect(() => {
    // Close mention menu when clicking outside
    const handleClickOutside = (event: MouseEvent) => {
      if (mentionMenuRef.current && !mentionMenuRef.current.contains(event.target as Node) &&
          messageInputRef.current && !messageInputRef.current.contains(event.target as Node)) {
        setShowMentionMenu(false);
      }
    };

    if (showMentionMenu) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showMentionMenu]);

  useEffect(() => {
    // Close fullscreen image on escape key
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && fullscreenImage) {
        setFullscreenImage(null);
      }
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [fullscreenImage]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Check if this is an /imagine command
    const imagineMatch = message.trim().match(/^\/imagine\s+(.+)$/i);
    if (imagineMatch && !filePreview) {
      const prompt = imagineMatch[1];
      try {
        setGeneratingImages(true);
        toast.loading("Generating images with AI...", { id: "imagen-generation" });
        
        const response = await imagenService.generateImages({
          prompt,
          number_of_images: 1,
          channel_id: channelId,
          dm_channel_id: dmChannelId
        });
        
        toast.success(`Generated ${response.images.length} images!`, { id: "imagen-generation" });
        
        // Prepend API URL to each image URL
        const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
        const attachmentUrls: string[] = response.images.map(url => `${API_URL}${url}`);
        
        // Send message with generated images as attachments
        const messageContent = `🎨 Generated images for: "${prompt}"`;
        if (channelId) {
          await sendMessage(channelId, messageContent, user?.username, user?.avatar_url, attachmentUrls, replyingTo?.id);
        } else if (dmChannelId) {
          await sendDMMessage(dmChannelId, messageContent, user?.username, user?.avatar_url, attachmentUrls, replyingTo?.id);
        }
        
        setMessage("");
        setReplyingTo(null);
      } catch (error: any) {
        console.error("Failed to generate images:", error);
        toast.error(error?.response?.data?.detail || "Failed to generate images", { id: "imagen-generation" });
      } finally {
        setGeneratingImages(false);
      }
      return;
    }
    
    // Check if this is a /generate command
    const generateMatch = message.trim().match(/^\/generate\s+(.+)$/i);
    if (generateMatch && !filePreview) {
      const prompt = generateMatch[1];
      try {
        setGeneratingText(true);
        toast.loading("Generating text with AI...", { id: "text-generation" });
        
        const response = await aiTextService.generateText({
          prompt,
          serverContext,
          channelContext
        });
        
        toast.success("Text generated successfully!", { id: "text-generation" });
        
        // Send the generated text as a message
        const messageContent = `${response.generated_text}`;
        if (channelId) {
          await sendMessage(channelId, messageContent, user?.username, user?.avatar_url, [], replyingTo?.id);
        } else if (dmChannelId) {
          await sendDMMessage(dmChannelId, messageContent, user?.username, user?.avatar_url, [], replyingTo?.id);
        }
        
        setMessage("");
        setReplyingTo(null);
      } catch (error: any) {
        console.error("Failed to generate text:", error);
        toast.error(error?.response?.data?.detail || "Failed to generate text", { id: "text-generation" });
      } finally {
        setGeneratingText(false);
      }
      return;
    }

    // Check if this is a /build command
    const buildMatch = message.trim().match(/^\/build\s+(.+)$/i);
    if (buildMatch && !filePreview) {
      const prompt = buildMatch[1];
      try {
        toast.loading("Parsing build prompt...", { id: "build-generation" });
        
        // Parse the build prompt
        const buildSpec = await buildService.parseBuild(prompt, serverId);
        
        // Show preview and ask for confirmation
        const buildDescription = getBuildDescription(buildSpec);
        toast.success(`Parsed build: ${buildDescription}. Executing...`, { id: "build-generation" });
        
        // Execute the build
        toast.loading("Building server structures...", { id: "build-execution" });
        const result = await buildService.executeBuild(buildSpec, serverId);
        
        if (result.success) {
          toast.success(result.message, { id: "build-execution" });
          
          // Send a message about the build
          const buildMessage = `🛠️ **Server Build Complete**\n\n${result.message}\n\n` +
            `- Created ${result.created_role_ids.length} roles\n` +
            `- Created ${result.created_channel_ids.length} channels`;
          
          if (channelId) {
            await sendMessage(channelId, buildMessage, user?.username, user?.avatar_url);
          }
          
          // Reload data instead of full page refresh
          if (result.created_server_id) {
            // New server created - navigate to it (handled by create-server-dialog)
          } else {
            // Category or channel added - reload channels
            if (serverId) {
              await loadChannels(serverId);
            }
          }
        } else {
          toast.error(result.message, { id: "build-execution" });
        }
        
        setMessage("");
      } catch (error: any) {
        console.error("Failed to execute build:", error);
        toast.error(error?.response?.data?.detail || "Failed to execute build", { id: "build-execution" });
      }
      return;
    }
    
    // Upload file if there's a preview
    if (filePreview) {
      try {
        setUploadingFile(true);
        const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
        const formData = new FormData();
        formData.append("file", filePreview.file);

        const response = await fetch(`${API_URL}/api/upload`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
          body: formData,
        });

        if (!response.ok) throw new Error("Upload failed");

        const data = await response.json();
        
        // Prepare attachment URL (with spoiler markers if needed)
        const attachmentUrl = filePreview.isSpoiler 
          ? `SPOILER_${data.url}` 
          : data.url;
        
        // Content should only be the text message (if any)
        const messageContent = message.trim();
        
        // Send message with attachment URL in attachments array
        if (channelId) {
          await sendMessage(channelId, messageContent, user?.username, user?.avatar_url, [attachmentUrl], replyingTo?.id);
        } else if (dmChannelId) {
          await sendDMMessage(dmChannelId, messageContent, user?.username, user?.avatar_url, [attachmentUrl], replyingTo?.id);
        }

        toast.success("File uploaded successfully!");
        removeFilePreview();
        setMessage("");
        setReplyingTo(null);
      } catch (error) {
        console.error("Failed to upload file:", error);
        toast.error("Failed to upload file");
      } finally {
        setUploadingFile(false);
      }
    } else if (message.trim()) {
      try {
        if (channelId) {
          // HTTP API automatically broadcasts via WebSocket
          await sendMessage(channelId, message, user?.username, user?.avatar_url, [], replyingTo?.id);
        } else if (dmChannelId) {
          await sendDMMessage(dmChannelId, message, user?.username, user?.avatar_url, [], replyingTo?.id);
        }
        setMessage("");
        setReplyingTo(null);
      } catch (error) {
        console.error("Failed to send message:", error);
      }
    }
  };

  const handleTyping = () => {
    if (wsClient.isConnected()) {
      // Throttle typing events - only send once every 2 seconds
      if (!typingTimeoutRef.current) {
        wsClient.sendTyping(channelId, dmChannelId);
        
        typingTimeoutRef.current = setTimeout(() => {
          typingTimeoutRef.current = null;
        }, 2000);
      }
    }
  };

  const handleMessageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    const cursorPos = e.target.selectionStart || 0;
    
    setMessage(value);
    handleTyping();
    
    // Detect slash commands at the start
    if (value === "/" || (value.startsWith("/") && !value.includes(" "))) {
      if (!showSlashCommands) {
        setSelectedSlashCommandIndex(0); // Reset selection when opening
      }
      setShowSlashCommands(true);
      setShowMentionMenu(false);
    } else {
      setShowSlashCommands(false);
      
      // Detect @ mention
      const textBeforeCursor = value.slice(0, cursorPos);
      const lastAtIndex = textBeforeCursor.lastIndexOf('@');
      
      if (lastAtIndex !== -1) {
        const textAfterAt = textBeforeCursor.slice(lastAtIndex + 1);
        // Check if there's a space after @ (which would end the mention)
        if (!textAfterAt.includes(' ')) {
          setShowMentionMenu(true);
          setMentionFilter(textAfterAt.toLowerCase());
          setMentionStartPos(lastAtIndex);
          setSelectedMentionIndex(0);
        } else {
          setShowMentionMenu(false);
        }
      } else {
        setShowMentionMenu(false);
      }
    }
  };

  const insertMention = (username: string) => {
    const beforeMention = message.slice(0, mentionStartPos);
    const afterMention = message.slice(mentionStartPos + mentionFilter.length + 1);
    const newMessage = `${beforeMention}@${username} ${afterMention}`;
    
    setMessage(newMessage);
    setShowMentionMenu(false);
    setMentionFilter("");
    
    // Focus back on input
    messageInputRef.current?.focus();
  };

  const handleSlashCommandSelect = (command: string) => {
    setMessage(command + " ");
    setShowSlashCommands(false);
    messageInputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Handle keyboard navigation for slash commands
    if (showSlashCommands) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setShowSlashCommands(false);
        return;
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedSlashCommandIndex((prev) => (prev + 1) % ACTIVE_COMMANDS.length);
        return;
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedSlashCommandIndex((prev) => (prev - 1 + ACTIVE_COMMANDS.length) % ACTIVE_COMMANDS.length);
        return;
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const selectedCommand = ACTIVE_COMMANDS[selectedSlashCommandIndex];
        if (selectedCommand) {
          handleSlashCommandSelect(selectedCommand.name);
        }
        return;
      }
    }
    
    if (showMentionMenu && filteredMembers.length > 0) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedMentionIndex((prev) => 
          prev < filteredMembers.length - 1 ? prev + 1 : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedMentionIndex((prev) => 
          prev > 0 ? prev - 1 : filteredMembers.length - 1
        );
      } else if (e.key === 'Enter' && filteredMembers[selectedMentionIndex]) {
        e.preventDefault();
        insertMention(filteredMembers[selectedMentionIndex].username);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setShowMentionMenu(false);
      }
    }
  };

  // Create a special @everyone option
  const everyoneOption = {
    id: '@everyone',
    username: 'everyone',
    status: 'special',
    avatar_url: undefined
  };

  // Create a special @here option
  const hereOption = {
    id: '@here',
    username: 'here',
    status: 'special',
    avatar_url: undefined
  };

  // Filter members and add special mentions
  const regularMembers = members.filter(member => 
    member.username.toLowerCase().startsWith(mentionFilter) && 
    member.id !== user?.id
  );

  const specialMentions = [];
  if ('everyone'.startsWith(mentionFilter)) {
    specialMentions.push(everyoneOption);
  }
  if ('here'.startsWith(mentionFilter)) {
    specialMentions.push(hereOption);
  }

  const filteredMembers = [...specialMentions, ...regularMembers].slice(0, 10); // Limit to 10 suggestions

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Create preview URL
    const url = URL.createObjectURL(file);
    setFilePreview({ file, url, isSpoiler: false });
    setShowUploadMenu(false);

    // Clear the input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    const items = event.clipboardData?.items;
    if (!items) return;

    // Look for an image in the clipboard
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      
      // Check if the item is an image
      if (item.type.startsWith('image/')) {
        event.preventDefault(); // Prevent default paste behavior
        
        const file = item.getAsFile();
        if (!file) continue;

        // Create preview URL directly from the file
        const url = URL.createObjectURL(file);
        setFilePreview({ file, url, isSpoiler: false });
        
        toast.success("Image pasted! Ready to send.");
        break; // Only handle the first image
      }
    }
  };

  const removeFilePreview = () => {
    if (filePreview) {
      URL.revokeObjectURL(filePreview.url);
      setFilePreview(null);
    }
  };

  const toggleSpoiler = () => {
    if (filePreview) {
      setFilePreview({ ...filePreview, isSpoiler: !filePreview.isSpoiler });
    }
  };

  // Cleanup preview URL on unmount
  useEffect(() => {
    return () => {
      if (filePreview) {
        URL.revokeObjectURL(filePreview.url);
      }
    };
  }, [filePreview]);

  // Listen for typing events
  useEffect(() => {
    const handleTypingEvent = (data: any) => {
      // Only show typing for the current channel/DM
      if (
        (channelId && data.channel_id === channelId) ||
        (dmChannelId && data.dm_channel_id === dmChannelId)
      ) {
        const userId = data.user_id;
        const username = data.username;

        setTypingUsers((prev) => {
          const newMap = new Map(prev);
          
          // Clear existing timeout if any
          const existing = newMap.get(userId);
          if (existing?.timeout) {
            clearTimeout(existing.timeout);
          }

          // Set new timeout to clear typing after 3 seconds
          const timeout = setTimeout(() => {
            setTypingUsers((current) => {
              const updated = new Map(current);
              updated.delete(userId);
              return updated;
            });
          }, 3000);

          newMap.set(userId, { username, timeout });
          return newMap;
        });
      }
    };

    wsClient.on("typing", handleTypingEvent);

    return () => {
      wsClient.off("typing", handleTypingEvent);
      // Clear all timeouts on unmount
      typingUsers.forEach((user) => {
        if (user.timeout) {
          clearTimeout(user.timeout);
        }
      });
    };
  }, [channelId, dmChannelId]);

  // Cleanup typing timeouts on unmount
  useEffect(() => {
    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
    };
  }, []);

  const formatTime = (timestamp: string) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  };

  // If this is a voice channel, render the voice channel component
  // This check is done after all hooks to avoid React hooks errors
  if (channelId && currentChannel && currentChannel.type === "voice") {
    return (
      <VoiceChannel
        serverId={serverId}
        channelId={channelId}
        channelName={currentChannel.name}
        channelType="voice"
      />
    );
  }

  return (
    <div className="flex-1 flex flex-col">
      {/* AI Image Gallery */}
      <AIImageGallery
        isOpen={showAIGallery}
        onClose={() => setShowAIGallery(false)}
        channelId={channelId}
      />

      {/* Slash Command Menu */}
      <SlashCommandMenu
        isOpen={showSlashCommands}
        onSelect={handleSlashCommandSelect}
        onClose={() => setShowSlashCommands(false)}
        selectedIndex={selectedSlashCommandIndex}
        onSelectedIndexChange={setSelectedSlashCommandIndex}
      />

      {/* Fullscreen Image Overlay */}
      {fullscreenImage && (
        <div 
          className="fixed inset-0 bg-black/95 z-50 flex items-center justify-center"
          onClick={() => setFullscreenImage(null)}
        >
          <Button
            variant="ghost"
            onClick={() => setFullscreenImage(null)}
            className="absolute top-4 right-4 p-2 hover:bg-white/10 text-white rounded-full"
            title="Close (ESC)"
          >
            <X className="w-6 h-6" />
          </Button>
          <img
            src={fullscreenImage}
            alt="Fullscreen view"
            className="max-w-[90vw] max-h-[90vh] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Channel header */}
      <div className="h-12 px-4 flex items-center justify-between border-b border-border shadow-sm">
        <div className="flex items-center">
          {dmChannelId ? (
            <>
              <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-sm font-semibold mr-3">
                {dmRecipient?.username?.charAt(0).toUpperCase() || "@"}
              </div>
              <h3 className="font-semibold text-foreground">
                {dmRecipient?.username || "Loading..."}
              </h3>
            </>
          ) : (
            <>
              <Hash className="w-6 h-6 text-muted-foreground mr-2" />
              <h3 className="font-semibold text-foreground">
                {currentChannel?.name || "channel"}
              </h3>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {/* AI Images Gallery Button */}
          {channelId && (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setShowAIGallery(true)}
              className="text-muted-foreground hover:text-foreground"
              title="View AI-Generated Images"
            >
              <ImageIcon className="w-5 h-5" />
            </Button>
          )}
          
          {/* Calendar Button */}
          <Button
            variant="ghost"
            size="icon"
            onClick={openCalendar}
            className="text-muted-foreground hover:text-foreground"
            title="View Calendar"
          >
            <Calendar className="w-5 h-5" />
          </Button>
        </div>
      </div>

      {/* Messages area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full text-muted-foreground">
            No messages yet. Start the conversation!
          </div>
        ) : (
          [...messages].sort((a, b) => 
            new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
          ).map((msg) => {
            const isOwnMessage = msg.author_id === user?.id;
            const repliedToMessage = msg.reply_to ? messages.find(m => m.id === msg.reply_to) : null;
            
            return (
              <div
                key={msg.id}
                id={`message-${msg.id}`}
                className="flex items-start group hover:bg-[#161921] -mx-4 px-4 py-1 transition-colors relative"
              >
                <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-sm font-semibold mr-4 flex-shrink-0 overflow-hidden">
                  {msg.author_avatar ? (
                    <img
                      src={
                        msg.author_avatar.startsWith('http')
                          ? msg.author_avatar
                          : `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}${msg.author_avatar}`
                      }
                      alt={msg.author_username || "User"}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>{msg.author_username?.charAt(0).toUpperCase() || "U"}</span>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  {/* Reply Preview */}
                  {repliedToMessage && (
                    <div 
                      className="mb-1 flex items-center gap-2 text-xs cursor-pointer hover:bg-[#0c0e12] rounded p-1 -ml-1 transition-colors"
                      onClick={() => {
                        const element = document.getElementById(`message-${repliedToMessage.id}`);
                        if (element) {
                          element.scrollIntoView({ behavior: 'smooth', block: 'center' });
                          element.classList.add('bg-primary/10');
                          setTimeout(() => element.classList.remove('bg-primary/10'), 2000);
                        }
                      }}
                      title="Jump to message"
                    >
                      <div className="w-0.5 h-4 bg-muted-foreground rounded-full" />
                      <Reply className="w-3 h-3 text-muted-foreground" />
                      <span className="text-muted-foreground font-semibold">
                        {repliedToMessage.author_username || "Unknown User"}
                      </span>
                      <span className="text-muted-foreground truncate max-w-md">
                        {repliedToMessage.content?.substring(0, 100) || "(attachment)"}
                        {repliedToMessage.content && repliedToMessage.content.length > 100 && "..."}
                      </span>
                    </div>
                  )}
                  
                  <div className="flex items-baseline gap-2">
                    <span
                      className="font-semibold hover:underline cursor-pointer"
                      style={{
                        color: isOwnMessage 
                          ? undefined 
                          : (getHighestRoleColor(memberRoles[msg.author_id] || [], serverRoles) || undefined)
                      }}
                    >
                      {msg.author_username || "Unknown User"}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {formatTime(msg.created_at)}
                    </span>
                    {/* Edit Indicator */}
                    {msg.edited_at && (
                      <span className="text-xs text-muted-foreground">(edited)</span>
                    )}
                  </div>
                  
                  {/* Message Content */}
                  {msg.content && <MessageContent content={msg.content} currentUserId={user?.id} serverId={serverId} />}
                  
                  {/* Attachments */}
                  {msg.attachments && msg.attachments.length > 0 && (
                    <div className="mt-2 space-y-2">
                      {msg.attachments.map((url, idx) => {
                        const isSpoiler = url.startsWith('SPOILER_');
                        const cleanUrl = isSpoiler ? url.replace('SPOILER_', '') : url;
                        const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
                        const fullUrl = cleanUrl.startsWith('http') ? cleanUrl : `${API_URL}${cleanUrl}`;
                        
                        return (
                          <div key={idx} className="relative max-w-md">
                            <img
                              src={fullUrl}
                              alt="attachment"
                              onClick={() => setFullscreenImage(fullUrl)}
                              className={`rounded cursor-pointer hover:opacity-90 transition-opacity ${isSpoiler ? 'blur-md hover:blur-none' : ''}`}
                              title={isSpoiler ? 'Click to reveal spoiler' : 'Click to view fullscreen'}
                            />
                            {isSpoiler && (
                              <div className="absolute top-2 left-2 bg-black/70 text-white px-2 py-1 text-xs rounded pointer-events-none">
                                SPOILER
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Edit Form - Show when editing */}
                  {editingMessage?.id === msg.id && (
                    <div className="mt-2">
                      <MessageEditForm
                        message={msg}
                        channelId={channelId}
                        onCancel={() => {
                          setEditingMessage(null);
                          setEditContent("");
                        }}
                        onSuccess={() => {
                          setEditingMessage(null);
                          setEditContent("");
                        }}
                      />
                    </div>
                  )}

                  {/* Reactions Display - Below the message */}
                  <MessageReactions
                    message={msg}
                    channelId={channelId}
                    userId={user?.id}
                  />

                  {/* Pin Indicator */}
                  {msg.pinned && (
                    <div className="flex items-center gap-1 text-xs text-primary mt-1">
                      <Pin className="w-3 h-3" />
                      <span>Pinned</span>
                    </div>
                  )}
                </div>
                            
                {/* Message Actions - Show on hover */}
                {editingMessage?.id !== msg.id && (
                  <MessageActions
                    message={msg}
                    channelId={channelId}
                    isOwnMessage={isOwnMessage}
                    onReply={(msg) => setReplyingTo(msg)}
                    onEdit={(msg) => {
                      setEditingMessage(msg);
                      setEditContent(msg.content);
                    }}
                  />
                )}
              </div>
            );
          })
        )}
            <div ref={messagesEndRef} />
          </div>

      {/* Typing indicator */}
      {typingUsers.size > 0 && (
        <div className="px-4 py-2">
          <div className="text-sm text-muted-foreground flex items-center">
            <span className="inline-flex gap-1 mr-2">
              <span className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: "0ms" }} />
              <span className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: "150ms" }} />
              <span className="w-2 h-2 bg-muted-foreground rounded-full animate-bounce" style={{ animationDelay: "300ms" }} />
            </span>
            {Array.from(typingUsers.values()).length === 1 ? (
              <span>
                <strong className="text-foreground">{Array.from(typingUsers.values())[0].username}</strong> is typing...
              </span>
            ) : Array.from(typingUsers.values()).length === 2 ? (
              <span>
                <strong className="text-foreground">{Array.from(typingUsers.values())[0].username}</strong> and{" "}
                <strong className="text-foreground">{Array.from(typingUsers.values())[1].username}</strong> are typing...
              </span>
            ) : (
              <span>
                <strong className="text-foreground">Several people</strong> are typing...
              </span>
            )}
          </div>
        </div>
      )}

      {/* Message input */}
      <div className="px-4 pb-6">
        {/* Reply Indicator */}
        <MessageReplyIndicator
          replyingTo={replyingTo}
          onCancel={() => setReplyingTo(null)}
        />

        {/* File Preview */}
        {filePreview && (
          <div className="mb-2 bg-[#0c0e12] rounded-lg p-3 border border-border">
            <div className="flex items-start gap-3">
              {/* Preview */}
              <div className="relative">
                {filePreview.file.type.startsWith("image/") ? (
                  <div className="relative">
                    <img
                      src={filePreview.url}
                      alt={filePreview.file.name}
                      className={`w-20 h-20 object-cover rounded ${
                        filePreview.isSpoiler ? "blur-md" : ""
                      }`}
                    />
                    {filePreview.isSpoiler && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/20 rounded">
                        <EyeOff className="w-6 h-6 text-white" />
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="w-20 h-20 bg-[#161921] rounded flex items-center justify-center">
                    <File className="w-8 h-8 text-muted-foreground" />
                  </div>
                )}
              </div>

              {/* File info */}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-foreground truncate">
                  {filePreview.file.name}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {(filePreview.file.size / 1024).toFixed(2)} KB
                  {filePreview.isSpoiler && " • Marked as spoiler"}
                </p>
                
                {/* Action buttons */}
                <div className="flex gap-2 mt-2">
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={toggleSpoiler}
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                  >
                    {filePreview.isSpoiler ? (
                      <>
                        <Eye className="w-3 h-3 mr-1" />
                        Remove Spoiler
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3 h-3 mr-1" />
                        Mark as Spoiler
                      </>
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    type="button"
                    onClick={removeFilePreview}
                    className="h-7 px-2 text-xs text-red-500 hover:text-red-400"
                  >
                    <X className="w-3 h-3 mr-1" />
                    Remove
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSendMessage} className="relative">
          {/* Markdown Formatting Toolbar */}
          <MarkdownInputHelper
            value={message}
            onChange={setMessage}
            showPreview={showMarkdownPreview}
            onTogglePreview={setShowMarkdownPreview}
          />

          {/* Hidden file input */}
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={handleFileUpload}
            accept="image/*,video/*,.pdf,.doc,.docx,.txt"
          />

          {/* Upload menu popover */}
          {showUploadMenu && (
            <div
              ref={uploadMenuRef}
              className="absolute bottom-full left-4 mb-2 bg-[#0c0e12] border border-border rounded-lg shadow-lg py-2 z-10 min-w-[200px]"
            >
              <Button
                variant="ghost"
                type="button"
                onClick={() => {
                  fileInputRef.current?.click();
                }}

                disabled={uploadingFile || !!filePreview}
                className="w-full justify-start px-4 py-2 h-auto text-left text-sm text-foreground hover:bg-[#161921] transition-colors flex items-center disabled:opacity-50"
              >
                <Upload className="w-4 h-4 mr-3 text-primary" />
                {filePreview ? "File Selected" : uploadingFile ? "Uploading..." : "Upload File"}
              </Button>
            </div>
          )}

          <div className="flex items-center bg-[#161921] rounded-lg">
            <Button
              variant="ghost"
              type="button"
              onClick={() => setShowUploadMenu(!showUploadMenu)}
              className="p-3 h-auto text-muted-foreground hover:text-foreground transition-colors"
            >
              <Plus className="w-5 h-5" />
            </Button>
            {/* Mention autocomplete dropdown */}
            {showMentionMenu && filteredMembers.length > 0 && (
              <div
                ref={mentionMenuRef}
                className="absolute bottom-full left-4 mb-2 bg-[#0c0e12] border border-border rounded-lg shadow-lg py-2 z-10 min-w-[250px] max-h-[300px] overflow-y-auto"
              >
                {filteredMembers.map((member, index) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => insertMention(member.username)}
                    className={`w-full flex items-center px-3 py-2 text-left transition-colors ${
                      index === selectedMentionIndex
                        ? "bg-primary text-white"
                        : "text-foreground hover:bg-[#161921]"
                    }`}
                  >
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold mr-3 ${
                      member.status === 'special' ? 'bg-blue-500' : 'bg-primary'
                    }`}>
                      {member.status === 'special' ? '@' : member.username.charAt(0).toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <div className="text-sm font-medium">
                        {member.status === 'special' ? `@${member.username}` : member.username}
                      </div>
                      {member.status === 'special' && (
                        <div className="text-xs opacity-70">
                          {member.username === 'everyone' ? 'Notify all members' : 'Notify online members'}
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}

            <input
              ref={messageInputRef}
              type="text"
              name="message"
              value={message}
              onChange={handleMessageChange}
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              autoComplete="off"
              disabled={uploadingFile || generatingImages || generatingText}
              placeholder={
                generatingImages
                  ? "Generating images with AI..."
                  : generatingText
                  ? "Generating text with AI..."
                  : `Message ${dmChannelId ? `@${dmRecipient?.username || "User"}` : `#${currentChannel?.name || "channel"}`} • Type / for AI commands`
              }
              className="flex-1 bg-transparent px-2 py-3 text-foreground placeholder-muted-foreground focus:outline-none disabled:opacity-50"
            />
            <div className="flex items-center pr-2 gap-2 relative">
              {/* AI Image Generation Indicator */}
              {generatingImages && (
                <div className="flex items-center gap-2 text-primary">
                  <Sparkles className="w-5 h-5 animate-pulse" />
                  <span className="text-xs">Generating images...</span>
                </div>
              )}
              
              {/* AI Text Generation Indicator */}
              {generatingText && (
                <div className="flex items-center gap-2 text-primary">
                  <Sparkles className="w-5 h-5 animate-pulse" />
                  <span className="text-xs">Generating text...</span>
                </div>
              )}
              
              {/* Enhanced Emoji/GIF Picker */}
              <EnhancedEmojiPicker
                isOpen={showEmojiPicker}
                onClose={() => setShowEmojiPicker(false)}
                onSelect={(value) => {
                  setMessage(prev => prev + value);
                  setShowEmojiPicker(false);
                  messageInputRef.current?.focus();
                }}
              />
              
              <Button
                variant="ghost"
                type="button"
                onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                className="p-1 h-auto text-muted-foreground hover:text-foreground transition-colors"
              >
                <Smile className="w-5 h-5" />
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
