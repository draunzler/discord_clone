"use client";
import { Button } from "@/components/ui/button";
import { X, Shield, Smile, Volume, Users as UsersIcon, Settings as SettingsIcon, Upload, Trash2 } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { RoleEditDialog } from "@/components/role-edit-dialog";
import { Input } from "./ui/input";

interface ServerSettingsProps {
  serverId: string;
  serverName: string;
  onClose: () => void;
}

type SettingsTab = "overview" | "roles" | "emoji" | "soundboard" | "members";

export function ServerSettings({ serverId, serverName, onClose }: ServerSettingsProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("overview");

  useEffect(() => {
    // Handle escape key to close settings
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [onClose]);

  const tabs = [
    { id: "overview" as const, label: "Overview", icon: SettingsIcon },
    { id: "roles" as const, label: "Roles", icon: Shield },
    { id: "emoji" as const, label: "Emoji", icon: Smile },
    { id: "soundboard" as const, label: "Soundboard", icon: Volume },
    { id: "members" as const, label: "Members", icon: UsersIcon },
  ];

  return (
    <div className="h-screen flex items-center justify-center w-full relative">
      {/* Close button - Top Right */}
      <Button
        variant="outline"
        onClick={onClose}
        className="absolute top-6 right-6 p-2 hover:bg-[#0c0e12] text-muted-foreground hover:text-foreground rounded-full transition-colors z-10"
        title="Close Settings (ESC)"
      >
        <X className="w-6 h-6" />
      </Button>

      {/* Settings container */}
      <div className="w-full max-w-8xl h-[85vh] flex rounded-lg mx-8">
        {/* Sidebar with tabs */}
        <div className="w-60 bg-[#0c0e12] flex flex-col rounded-l-lg">
          {/* Header */}
          <div className="h-16 px-4 flex items-center border-b border-border">
            <h2 className="font-semibold text-foreground truncate">{serverName}</h2>
          </div>

          {/* Navigation tabs */}
          <div className="flex-1 overflow-y-auto overflow-x-hidden py-4">
            <div className="px-2 mb-2">
              <h3 className="text-xs font-semibold text-muted-foreground px-2 mb-1">SERVER SETTINGS</h3>
            </div>
            
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <Button
                  key={tab.id}
                  variant="ghost"
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full justify-start px-4 py-2 text-left text-sm transition-colors flex items-center rounded mx-2 ${
                    activeTab === tab.id
                      ? "bg-[#161921] text-foreground"
                      : "text-muted-foreground"
                  }`}
                >
                  <Icon className="w-4 h-4 mr-3" />
                  {tab.label}
                </Button>
              );
            })}
          </div>
        </div>

        {/* Main content area */}
        <div className="flex-1 flex flex-col overflow-hidden rounded-r-lg">
          {/* Tab content header */}
          <div className="h-16 px-6 flex items-center border-b border-border">
            <h1 className="text-xl font-semibold text-foreground">
              {tabs.find((t) => t.id === activeTab)?.label}
            </h1>
          </div>

          {/* Tab content */}
          <div className="flex-1 overflow-y-auto p-6">
            {activeTab === "overview" && <OverviewTab serverId={serverId} serverName={serverName} />}
            {activeTab === "roles" && <RolesTab serverId={serverId} />}
            {activeTab === "emoji" && <EmojiTab serverId={serverId} />}
            {activeTab === "soundboard" && <SoundboardTab serverId={serverId} />}
            {activeTab === "members" && <MembersTab serverId={serverId} />}
          </div>
        </div>
      </div>
    </div>
  );
}

// Tab content components
function OverviewTab({ serverId, serverName }: { serverId: string; serverName: string }) {
  const [name, setName] = useState(serverName);
  const [description, setDescription] = useState("");
  const [currentIconUrl, setCurrentIconUrl] = useState<string | null>(null);
  const [iconPreview, setIconPreview] = useState<string | null>(null);
  const [iconFile, setIconFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Load current server details
  useEffect(() => {
    const loadServerDetails = async () => {
      try {
        const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
        const response = await fetch(`${API_URL}/api/servers/${serverId}`, {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        });
        
        if (response.ok) {
          const serverData = await response.json();
          setCurrentIconUrl(serverData.icon_url || null);
          setName(serverData.name);
        }
      } catch (error) {
        console.error("Failed to load server details:", error);
      }
    };

    loadServerDetails();
  }, [serverId]);

  const handleIconChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith("image/")) {
      toast.error("Please select an image file");
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be less than 5MB");
      return;
    }

    setIconFile(file);
    const reader = new FileReader();
    reader.onloadend = () => {
      setIconPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveChanges = async () => {
    try {
      setUploading(true);
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

      // Upload icon if changed
      if (iconFile) {
        const formData = new FormData();
        formData.append("file", iconFile);

        const uploadResponse = await fetch(`${API_URL}/api/upload`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
          body: formData,
        });

        if (!uploadResponse.ok) throw new Error("Failed to upload icon");

        const uploadData = await uploadResponse.json();
        
        // Update server with new icon URL
        await fetch(`${API_URL}/api/servers/${serverId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
          body: JSON.stringify({
            name,
            icon_url: uploadData.url,
          }),
        });
      } else {
        // Just update name and description
        await fetch(`${API_URL}/api/servers/${serverId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
          body: JSON.stringify({ name }),
        });
      }

      toast.success("Server settings updated successfully!");
      
      // Reload the page to refresh server list
      window.location.reload();
    } catch (error) {
      console.error("Failed to update server:", error);
      toast.error("Failed to update server settings");
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveIcon = () => {
    setIconFile(null);
    setIconPreview(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="max-w-2xl">
      <div className="bg-[#161921] rounded-lg p-6">
        <h3 className="text-lg font-semibold text-foreground mb-4">Server Overview</h3>
        <div className="space-y-6">
          {/* Server Icon */}
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-3">
              Server Icon
            </label>
            <div className="flex items-center gap-4">
              <div className="relative">
                {iconPreview ? (
                  <img
                    src={iconPreview}
                    alt="Server icon preview"
                    className="w-24 h-24 rounded-full object-cover border-2 border-primary"
                  />
                ) : currentIconUrl ? (
                  <img
                    src={
                      currentIconUrl.startsWith('http') 
                        ? currentIconUrl 
                        : `${process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"}${currentIconUrl}`
                    }
                    alt="Server icon"
                    className="w-24 h-24 rounded-full object-cover"
                  />
                ) : (
                  <div className="w-24 h-24 rounded-full bg-primary flex items-center justify-center text-2xl font-semibold text-white">
                    {name.charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleIconChange}
                  className="hidden"
                />
                <Button
                  type="button"
                  variant="default"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2"
                >
                  Upload Image
                </Button>
                {iconPreview && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleRemoveIcon}
                    className="px-4 py-2"
                  >
                    Remove Image
                  </Button>
                )}
                <p className="text-xs text-muted-foreground">
                  Recommended: 512x512px, Max 5MB
                </p>
              </div>
            </div>
          </div>

          {/* Server Name */}
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2">
              Server Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 bg-[#0c0e12] text-foreground border border-border rounded focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          {/* Server Description */}
          <div>
            <label className="block text-sm font-medium text-muted-foreground mb-2">
              Server Description
            </label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Enter a server description..."
              className="w-full px-3 py-2 bg-[#0c0e12] text-foreground border border-border rounded focus:outline-none focus:ring-2 focus:ring-primary resize-none"
            />
          </div>

          <Button
            variant="default"
            onClick={handleSaveChanges}
            disabled={uploading}
            className="px-4 py-2"
          >
            {uploading ? "Saving..." : "Save Changes"}
          </Button>
        </div>
      </div>
    </div>
  );
}

function RolesTab({ serverId }: { serverId: string }) {
  const [roles, setRoles] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [editingRole, setEditingRole] = useState<any>(null);

  useEffect(() => {
    loadRoles();
  }, [serverId]);

  const loadRoles = async () => {
    try {
      setLoading(true);
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      const response = await fetch(`${API_URL}/api/servers/${serverId}/roles`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (response.ok) {
        const data = await response.json();
        setRoles(data);
      }
    } catch (error) {
      console.error("Error loading roles:", error);
      toast.error("Failed to load roles");
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteRole = async (roleId: string, roleName: string) => {
    if (!confirm(`Are you sure you want to delete the role "${roleName}"?`)) {
      return;
    }

    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      const response = await fetch(`${API_URL}/api/servers/${serverId}/roles/${roleId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (!response.ok) {
        throw new Error("Failed to delete role");
      }

      toast.success("Role deleted successfully!");
      loadRoles();
    } catch (error) {
      console.error("Error deleting role:", error);
      toast.error("Failed to delete role");
    }
  };

  return (
    <div className="max-w-4xl">
      <div className="bg-[#161921] rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-foreground">Server Roles</h3>
            <p className="text-muted-foreground text-sm mt-1">
              Manage roles and permissions for your server members.
            </p>
          </div>
          <Button 
            variant="default" 
            className="px-4 py-2"
            onClick={() => setShowCreateDialog(true)}
          >
            Create Role
          </Button>
        </div>
        
        {loading ? (
          <div className="mt-6 text-center py-12">
            <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-muted-foreground mt-4">Loading...</p>
          </div>
        ) : (
          <div className="mt-6 space-y-3">
            {roles.map((role) => (
              <div key={role.id} className="p-4 bg-[#0c0e12] rounded border border-border hover:border-primary/50 transition-colors">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Shield className="w-5 h-5" style={{ color: role.color }} />
                    <div>
                      <div className="text-foreground font-medium" style={{ color: role.color }}>
                        @{role.name}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {role.permissions.administrator && "Administrator • "}
                        Position: {role.position}
                      </div>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Button 
                      variant="ghost" 
                      className="text-sm h-auto"
                      onClick={() => setEditingRole(role)}
                    >
                      Edit
                    </Button>
                    <Button 
                      variant="ghost" 
                      className="text-sm h-auto text-red-500 hover:text-red-400"
                      onClick={() => handleDeleteRole(role.id, role.name)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Create/Edit Dialog */}
      {(showCreateDialog || editingRole) && (
        <RoleEditDialog
          serverId={serverId}
          role={editingRole}
          onClose={() => {
            setShowCreateDialog(false);
            setEditingRole(null);
            loadRoles();
          }}
        />
      )}
    </div>
  );
}

function EmojiTab({ serverId }: { serverId: string }) {
  const [emojis, setEmojis] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showUploadDialog, setShowUploadDialog] = useState(false);
  const [emojiName, setEmojiName] = useState("");
  const [emojiFile, setEmojiFile] = useState<File | null>(null);
  const [emojiPreview, setEmojiPreview] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadEmojis();
  }, [serverId]);

  const loadEmojis = async () => {
    try {
      setLoading(true);
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      const response = await fetch(`${API_URL}/api/servers/${serverId}`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (!response.ok) {
        throw new Error("Failed to load server");
      }

      const data = await response.json();
      setEmojis(data.custom_emojis || []);
    } catch (error) {
      console.error("Error loading emojis:", error);
      toast.error("Failed to load custom emojis");
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image file");
      return;
    }

    if (file.size > 256 * 1024) {
      toast.error("Emoji file must be less than 256KB");
      return;
    }

    setEmojiFile(file);

    const reader = new FileReader();
    reader.onload = () => {
      setEmojiPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleUploadEmoji = async () => {
    if (!emojiName.trim() || !emojiFile) {
      toast.error("Please provide emoji name and file");
      return;
    }

    try {
      setUploading(true);
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      const formData = new FormData();
      formData.append("name", emojiName.trim());
      formData.append("file", emojiFile);

      const response = await fetch(`${API_URL}/api/servers/${serverId}/emojis`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: formData,
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || "Failed to upload emoji");
      }

      toast.success("Emoji uploaded successfully!");
      setShowUploadDialog(false);
      setEmojiName("");
      setEmojiFile(null);
      setEmojiPreview(null);
      loadEmojis();
    } catch (error: any) {
      console.error("Error uploading emoji:", error);
      toast.error(error.message || "Failed to upload emoji");
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteEmoji = async (emojiId: string, emojiName: string) => {
    if (!confirm(`Are you sure you want to delete :${emojiName}:?`)) {
      return;
    }

    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      const response = await fetch(`${API_URL}/api/servers/${serverId}/emojis/${emojiId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (!response.ok) {
        throw new Error("Failed to delete emoji");
      }

      toast.success("Emoji deleted successfully!");
      loadEmojis();
    } catch (error) {
      console.error("Error deleting emoji:", error);
      toast.error("Failed to delete emoji");
    }
  };

  const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  return (
    <div className="max-w-4xl">
      <div className="bg-[#161921] rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold text-foreground">Custom Emoji</h3>
            <p className="text-muted-foreground text-sm mt-1">
              {emojis.length}/50 emoji slots used
            </p>
          </div>
          <Button 
            variant="default" 
            className="px-4 py-2"
            onClick={() => setShowUploadDialog(true)}
            disabled={emojis.length >= 50}
          >
            <Upload className="w-4 h-4 mr-2" />
            Upload Emoji
          </Button>
        </div>
        
        {loading ? (
          <div className="mt-6 text-center py-12">
            <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-muted-foreground mt-4">Loading...</p>
          </div>
        ) : emojis.length === 0 ? (
          <div className="mt-6 text-center py-12">
            <Smile className="w-16 h-16 mx-auto text-muted-foreground opacity-50 mb-4" />
            <p className="text-muted-foreground">No custom emoji yet</p>
            <p className="text-muted-foreground text-sm mt-2">Upload your first emoji to get started!</p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-4 gap-4">
            {emojis.map((emoji) => (
              <div
                key={emoji.id}
                className="bg-[#0c0e12] rounded-lg p-4 flex flex-col items-center justify-center group relative hover:bg-[#161921] transition-colors"
              >
                <img
                  src={`${API_URL}${emoji.url}`}
                  alt={emoji.name}
                  className="w-16 h-16 object-contain mb-2"
                />
                <p className="text-sm text-foreground font-medium truncate w-full text-center">
                  :{emoji.name}:
                </p>
                <Button
                  variant="ghost"
                  size="icon"
                  className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity bg-red-500/20 hover:bg-red-500/30 text-red-500"
                  onClick={() => handleDeleteEmoji(emoji.id, emoji.name)}
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Upload Dialog */}
      {showUploadDialog && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999]">
          <div className="bg-[#161921] rounded-lg p-6 w-full max-w-md">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-foreground">Upload Custom Emoji</h3>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => {
                  setShowUploadDialog(false);
                  setEmojiName("");
                  setEmojiFile(null);
                  setEmojiPreview(null);
                }}
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            <div className="space-y-4">
              {/* Preview */}
              <div className="flex justify-center">
                <div className="w-32 h-32 bg-[#0c0e12] rounded-lg flex items-center justify-center border-2 border-dashed border-border">
                  {emojiPreview ? (
                    <img src={emojiPreview} alt="Preview" className="w-24 h-24 object-contain" />
                  ) : (
                    <Smile className="w-12 h-12 text-muted-foreground opacity-50" />
                  )}
                </div>
              </div>

              {/* Emoji Name */}
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">
                  Emoji Name
                </label>
                <input
                  type="text"
                  value={emojiName}
                  onChange={(e) => setEmojiName(e.target.value.replace(/[^a-zA-Z0-9_]/g, ""))}
                  placeholder="my_cool_emoji"
                  maxLength={32}
                  className="w-full px-3 py-2 bg-[#0c0e12] border border-border rounded-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Letters, numbers, and underscores only
                </p>
              </div>

              {/* File Upload */}
              <div>
                <label className="block text-sm font-medium text-muted-foreground mb-2">
                  Emoji Image
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileChange}
                />
                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="w-4 h-4 mr-2" />
                  {emojiFile ? emojiFile.name : "Choose File"}
                </Button>
                <p className="text-xs text-muted-foreground mt-1">
                  Recommended: 128x128px, max 256KB
                </p>
              </div>

              {/* Actions */}
              <div className="flex gap-2 pt-4">
                <Button
                  variant="outline"
                  className="flex-1"
                  onClick={() => {
                    setShowUploadDialog(false);
                    setEmojiName("");
                    setEmojiFile(null);
                    setEmojiPreview(null);
                  }}
                >
                  Cancel
                </Button>
                <Button
                  variant="default"
                  className="flex-1"
                  onClick={handleUploadEmoji}
                  disabled={!emojiName.trim() || !emojiFile || uploading}
                >
                  {uploading ? "Uploading..." : "Upload"}
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SoundboardTab({ serverId }: { serverId: string }) {
  return (
    <div className="max-w-4xl">
      <div className="bg-[#161921] rounded-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-foreground">Soundboard</h3>
          <Button variant="default" className="px-4 py-2">
            Add Sound
          </Button>
        </div>
        <p className="text-muted-foreground text-sm">
          Upload sound clips for voice channels.
        </p>
        <div className="mt-6 text-center py-12">
          <Volume className="w-16 h-16 mx-auto text-muted-foreground opacity-50 mb-4" />
          <p className="text-muted-foreground">No sounds uploaded yet</p>
        </div>
      </div>
    </div>
  );
}

function MembersTab({ serverId }: { serverId: string }) {
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    loadMembers();
  }, [serverId]);

  const loadMembers = async () => {
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      const response = await fetch(`${API_URL}/api/servers/${serverId}/members`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (!response.ok) throw new Error("Failed to load members");

      const data = await response.json();
      setMembers(data);
    } catch (error) {
      console.error("Error loading members:", error);
      toast.error("Failed to load server members");
    } finally {
      setLoading(false);
    }
  };

  const filteredMembers = members.filter(member =>
    member.username.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="max-w-4xl">
      <div className="bg-[#161921] rounded-lg p-6">
        <h3 className="text-lg font-semibold text-foreground mb-4">Server Members</h3>
        <p className="text-muted-foreground text-sm mb-6">
          {members.length} member{members.length !== 1 ? 's' : ''} in this server
        </p>

        {/* Search */}
        <div className="mb-6">
          <Input
            placeholder="Search members..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="max-w-md"
          />
        </div>

        {/* Members List */}
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          </div>
        ) : filteredMembers.length === 0 ? (
          <p className="text-muted-foreground text-center py-8">No members found</p>
        ) : (
          <div className="space-y-2">
            {filteredMembers.map((member) => {
              const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
              const avatarUrl = member.avatar_url
                ? member.avatar_url.startsWith('http')
                  ? member.avatar_url
                  : `${API_URL}${member.avatar_url}`
                : null;

              return (
                <div
                  key={member.id}
                  className="flex items-center gap-3 p-3 rounded-lg bg-[#0c0e12] hover:bg-[#1a1d29] transition-colors"
                >
                  {/* Avatar */}
                  <div className="w-10 h-10 rounded-full bg-primary flex items-center justify-center text-sm font-semibold flex-shrink-0 overflow-hidden">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt={member.username} className="w-full h-full object-cover" />
                    ) : (
                      member.username.charAt(0).toUpperCase()
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-foreground truncate">{member.username}</div>
                    <div className="text-xs text-muted-foreground truncate">{member.email}</div>
                  </div>

                  {/* Status Badge */}
                  <div className="flex items-center gap-2">
                    <div className={`w-2 h-2 rounded-full ${
                      member.status === 'online' ? 'bg-green-500' :
                      member.status === 'idle' ? 'bg-yellow-500' :
                      member.status === 'dnd' ? 'bg-red-500' :
                      'bg-gray-500'
                    }`} />
                    <span className="text-xs text-muted-foreground capitalize">{member.status || 'offline'}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

