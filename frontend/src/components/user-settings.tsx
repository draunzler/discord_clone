"use client";

import { Button } from "@/components/ui/button";
import { X, User as UserIcon, Bell, Key, Shield, Palette, LogOut, Upload, Plus, Trash2 } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/auth-context";
import { toast } from "sonner";
import { api } from "@/lib/api";

interface UserSettingsProps {
  onClose: () => void;
}

type SettingsTab = "account" | "profile" | "privacy" | "notifications" | "appearance";

export function UserSettings({ onClose }: UserSettingsProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>("account");
  const { user } = useAuth();

  // Close settings on Escape key press
  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  const tabs = [
    { id: "account", label: "My Account", icon: UserIcon },
    { id: "profile", label: "User Profile", icon: UserIcon },
    { id: "privacy", label: "Privacy & Safety", icon: Shield },
    { id: "notifications", label: "Notifications", icon: Bell },
    { id: "appearance", label: "Appearance", icon: Palette },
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
          <div className="p-4 border-b border-border">
            <h2 className="text-lg font-semibold text-foreground">User Settings</h2>
            <p className="text-sm text-muted-foreground">{user?.username}</p>
          </div>
          <nav className="flex-1 py-2 space-y-1 overflow-y-auto">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <Button
                  key={tab.id}
                  variant="ghost"
                  onClick={() => setActiveTab(tab.id as SettingsTab)}
                  className={`w-full justify-start px-4 py-2 text-left text-sm transition-colors ${
                    activeTab === tab.id
                      ? "bg-[#161921] text-foreground"
                      : "text-muted-foreground hover:text-foreground hover:bg-[#0c0e12]/50"
                  }`}
                >
                  <Icon className="w-4 h-4 mr-3" />
                  {tab.label}
                </Button>
              );
            })}
          </nav>
        </div>

        {/* Content area */}
        <div className="flex-1 rounded-r-lg overflow-y-auto">
          <div className="p-8">
            {activeTab === "account" && <AccountTab user={user} />}
            {activeTab === "profile" && <ProfileTab user={user} />}
            {activeTab === "privacy" && <PrivacyTab />}
            {activeTab === "notifications" && <NotificationsTab />}
            {activeTab === "appearance" && <AppearanceTab />}
          </div>
        </div>
      </div>
    </div>
  );
}

// Account Tab
function AccountTab({ user }: { user: any }) {
  const { logout } = useAuth();
  const [username, setUsername] = useState(user?.username || "");
  const [email, setEmail] = useState(user?.email || "");
  const [currentAvatarUrl, setCurrentAvatarUrl] = useState<string | null>(user?.avatar_url || null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Prepare display URL for avatar
  const getDisplayAvatarUrl = () => {
    if (avatarPreview) return avatarPreview; // Local preview
    if (!currentAvatarUrl) return null;
    
    const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    return currentAvatarUrl.startsWith('http') ? currentAvatarUrl : `${API_URL}${currentAvatarUrl}`;
  };

  const displayAvatarUrl = getDisplayAvatarUrl();

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error("Please upload an image file");
      return;
    }

    // Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be less than 5MB");
      return;
    }

    setAvatarFile(file);

    // Create preview
    const reader = new FileReader();
    reader.onload = () => {
      setAvatarPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveChanges = async () => {
    try {
      setUploading(true);
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

      let avatarUrl = user?.avatar_url;

      // Upload avatar if changed
      if (avatarFile) {
        const formData = new FormData();
        formData.append("file", avatarFile);

        const uploadResponse = await fetch(`${API_URL}/api/upload`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
          body: formData,
        });

        if (!uploadResponse.ok) throw new Error("Failed to upload avatar");

        const uploadData = await uploadResponse.json();
        avatarUrl = uploadData.url;
      }

      // Update user profile
      const response = await fetch(`${API_URL}/api/users/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          username,
          email,
          avatar_url: avatarUrl,
        }),
      });

      if (!response.ok) throw new Error("Failed to update profile");

      toast.success("Profile updated successfully!");
      
      // Reload the page to refresh user data
      setTimeout(() => {
        window.location.reload();
      }, 1000);
    } catch (error) {
      console.error("Failed to update profile:", error);
      toast.error("Failed to update profile");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground mb-2">My Account</h2>
        <p className="text-muted-foreground">Manage your account settings and profile</p>
      </div>

      <div className="space-y-6">
        {/* Avatar */}
        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-3">
            Avatar
          </label>
          <div className="flex items-center gap-4">
            <div className="relative">
              {displayAvatarUrl ? (
                <img
                  src={displayAvatarUrl}
                  alt="Avatar"
                  className="w-24 h-24 rounded-full object-cover border-2 border-primary"
                />
              ) : (
                <div className="w-24 h-24 rounded-full bg-primary flex items-center justify-center text-2xl font-semibold text-white">
                  {username.charAt(0).toUpperCase()}
                </div>
              )}
            </div>
            <div className="flex flex-col gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
              >
                Change Avatar
              </Button>
              {avatarFile && (
                <p className="text-xs text-muted-foreground">
                  Selected: {avatarFile.name}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Username */}
        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-2">
            Username
          </label>
          <input
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="w-full max-w-md px-3 py-2 bg-[#0c0e12] border border-border rounded-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        {/* Email */}
        <div>
          <label className="block text-sm font-medium text-muted-foreground mb-2">
            Email
          </label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full max-w-md px-3 py-2 bg-[#0c0e12] border border-border rounded-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
          />
        </div>

        {/* Save Button */}
        <div className="pt-4">
          <Button
            onClick={handleSaveChanges}
            disabled={uploading}
            className="min-w-[120px]"
          >
            {uploading ? "Saving..." : "Save Changes"}
          </Button>
        </div>

        {/* Account Management Section */}
        <div className="pt-8 mt-8 border-t border-border">
          <h3 className="text-lg font-semibold text-foreground mb-4">Account Management</h3>
          
          {/* Logout Button */}
          <div className="space-y-4">
            <div className="flex items-start justify-between p-4 bg-[#0c0e12] rounded-lg border border-border">
              <div className="flex-1">
                <h4 className="text-sm font-medium text-foreground mb-1">Log Out</h4>
                <p className="text-xs text-muted-foreground">
                  Sign out of your account on this device. You can log back in anytime.
                </p>
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowLogoutConfirm(true)}
                className="ml-4 border-red-500/50 text-red-500 hover:bg-red-500/10 hover:text-red-400"
              >
                <LogOut className="w-4 h-4 mr-2" />
                Log Out
              </Button>
            </div>

            {/* Switch Account Info */}
            <div className="p-4 bg-[#0c0e12] rounded-lg border border-border">
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                  <UserIcon className="w-4 h-4 text-primary" />
                </div>
                <div>
                  <h4 className="text-sm font-medium text-foreground mb-1">Switch Accounts</h4>
                  <p className="text-xs text-muted-foreground">
                    To switch to a different account, log out and sign in with different credentials.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Logout Confirmation Modal */}
      {showLogoutConfirm && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
          <div className="bg-[#161921] rounded-lg p-6 max-w-md w-full mx-4 shadow-2xl border border-border">
            <h3 className="text-xl font-bold text-foreground mb-3">Log Out</h3>
            <p className="text-muted-foreground mb-6">
              Are you sure you want to log out? You'll need to sign in again to access your account.
            </p>
            <div className="flex justify-end gap-3">
              <Button
                variant="ghost"
                onClick={() => setShowLogoutConfirm(false)}
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  setShowLogoutConfirm(false);
                  toast.success("Logged out successfully");
                  setTimeout(() => logout(), 500);
                }}
              >
                Log Out
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Profile Tab
function ProfileTab({ user }: { user: any }) {
  const [bannerFile, setBannerFile] = useState<File | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(user?.banner_url || null);
  const [bio, setBio] = useState(user?.bio || "");
  const [pronouns, setPronouns] = useState(user?.pronouns || "");
  const [tags, setTags] = useState<string[]>(user?.tags || []);
  const [tagInput, setTagInput] = useState("");
  const [themeColor1, setThemeColor1] = useState(user?.theme_colors?.[0] || "#5865F2");
  const [themeColor2, setThemeColor2] = useState(user?.theme_colors?.[1] || "#EB459E");
  const [uploading, setUploading] = useState(false);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const getDisplayBannerUrl = () => {
    if (bannerPreview && !bannerPreview.startsWith('blob:')) {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      return bannerPreview.startsWith('http') ? bannerPreview : `${API_URL}${bannerPreview}`;
    }
    return bannerPreview;
  };

  const displayBannerUrl = getDisplayBannerUrl();

  const handleBannerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error("Please upload an image file");
      return;
    }

    if (file.size > 8 * 1024 * 1024) {
      toast.error("Banner image must be less than 8MB");
      return;
    }

    setBannerFile(file);

    const reader = new FileReader();
    reader.onload = () => {
      setBannerPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveBanner = () => {
    setBannerFile(null);
    setBannerPreview(null);
  };

  const handleAddTag = () => {
    if (!tagInput.trim()) return;
    if (tags.length >= 10) {
      toast.error("Maximum 10 tags allowed");
      return;
    }
    if (tags.includes(tagInput.trim())) {
      toast.error("Tag already exists");
      return;
    }
    setTags([...tags, tagInput.trim()]);
    setTagInput("");
  };

  const handleRemoveTag = (tag: string) => {
    setTags(tags.filter(t => t !== tag));
  };

  const handleSaveProfile = async () => {
    try {
      setUploading(true);
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

      let bannerUrl = user?.banner_url;

      // Upload banner if changed
      if (bannerFile) {
        const formData = new FormData();
        formData.append("file", bannerFile);
        formData.append("upload_type", "banner");

        const uploadResponse = await fetch(`${API_URL}/api/upload`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
          body: formData,
        });

        if (!uploadResponse.ok) {
          throw new Error("Failed to upload banner");
        }

        const uploadData = await uploadResponse.json();
        bannerUrl = uploadData.url;
      }

      // Update profile
      const updateResponse = await fetch(`${API_URL}/api/users/me`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          banner_url: bannerUrl,
          bio: bio.trim() || null,
          pronouns: pronouns.trim() || null,
          tags: tags,
          theme_colors: [themeColor1, themeColor2],
        }),
      });

      if (!updateResponse.ok) {
        throw new Error("Failed to update profile");
      }

      toast.success("Profile updated successfully!");
      setBannerFile(null);
    } catch (error) {
      console.error("Error updating profile:", error);
      toast.error("Failed to update profile");
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground mb-2">User Profile</h2>
        <p className="text-muted-foreground">Customize how you appear to others</p>
      </div>

      {/* Banner */}
      <div>
        <label className="block text-sm font-medium text-muted-foreground mb-2">
          Profile Banner
        </label>
        <div className="space-y-4">
          <div className="relative w-full h-48 bg-gradient-to-r from-primary/20 to-primary/10 rounded-lg overflow-hidden border border-border">
            {displayBannerUrl ? (
              <img
                src={displayBannerUrl}
                alt="Banner"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                <Upload className="w-8 h-8" />
              </div>
            )}
          </div>
          <input
            ref={bannerInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={handleBannerChange}
          />
          <div className="flex gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => bannerInputRef.current?.click()}
              disabled={uploading}
            >
              <Upload className="w-4 h-4 mr-2" />
              Upload Banner
            </Button>
            {(bannerPreview || user?.banner_url) && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleRemoveBanner}
                disabled={uploading}
              >
                <Trash2 className="w-4 h-4 mr-2" />
                Remove
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Bio */}
      <div>
        <label className="block text-sm font-medium text-muted-foreground mb-2">
          Bio
        </label>
        <textarea
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          placeholder="Tell others about yourself..."
          maxLength={200}
          rows={4}
          className="w-full px-3 py-2 bg-[#0c0e12] border border-border rounded-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary resize-none"
        />
        <p className="text-xs text-muted-foreground mt-1">{bio.length}/200 characters</p>
      </div>

      {/* Pronouns */}
      <div>
        <label className="block text-sm font-medium text-muted-foreground mb-2">
          Pronouns
        </label>
        <input
          type="text"
          value={pronouns}
          onChange={(e) => setPronouns(e.target.value)}
          placeholder="e.g., he/him, she/her, they/them"
          maxLength={50}
          className="w-full max-w-md px-3 py-2 bg-[#0c0e12] border border-border rounded-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      {/* Tags */}
      <div>
        <label className="block text-sm font-medium text-muted-foreground mb-2">
          Tags ({tags.length}/10)
        </label>
        <p className="text-xs text-muted-foreground mb-3">
          Add tags that describe your interests, hobbies, or personality
        </p>
        <div className="flex flex-wrap gap-2 mb-3">
          {tags.map((tag) => (
            <div
              key={tag}
              className="flex items-center gap-1 px-3 py-1 bg-primary/20 text-primary rounded-full text-sm"
            >
              <span>{tag}</span>
              <button
                onClick={() => handleRemoveTag(tag)}
                className="hover:text-primary-foreground transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleAddTag();
              }
            }}
            placeholder="Add a tag..."
            maxLength={30}
            className="flex-1 max-w-md px-3 py-2 bg-[#0c0e12] border border-border rounded-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={handleAddTag}
            disabled={!tagInput.trim() || tags.length >= 10}
          >
            <Plus className="w-4 h-4 mr-1" />
            Add
          </Button>
        </div>
      </div>

      {/* Theme Colors */}
      <div>
        <label className="block text-sm font-medium text-muted-foreground mb-2">
          Profile Theme Colors
        </label>
        <p className="text-xs text-muted-foreground mb-3">
          Choose two colors for your profile card gradient theme
        </p>
        <div className="space-y-4">
          {/* Preview Card */}
          <div 
            className="p-6 rounded-lg border-2"
            style={{
              background: `
                linear-gradient(rgba(0,0,0,0.75), rgba(0,0,0,0.75)),
                linear-gradient(135deg, ${themeColor1} 0%, ${themeColor2} 100%)
              `,
              borderColor: themeColor1
            }}
          >
            <div className="flex items-center gap-4">
              <div 
                className="w-16 h-16 rounded-full border-4 bg-[#161921] flex items-center justify-center text-xl font-bold text-white"
                style={{
                  borderColor: themeColor1,
                  boxShadow: `0 0 20px ${themeColor1}40`
                }}
              >
                {user?.username?.charAt(0).toUpperCase() || "U"}
              </div>
              <div>
                <h3 className="text-lg font-bold text-white">{user?.username || "Username"}</h3>
                <p className="text-sm text-gray-300">This is how your profile will look</p>
              </div>
            </div>
          </div>

          {/* Color Pickers */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-2">
                Primary Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={themeColor1}
                  onChange={(e) => setThemeColor1(e.target.value)}
                  className="w-12 h-12 rounded cursor-pointer border border-border"
                />
                <input
                  type="text"
                  value={themeColor1}
                  onChange={(e) => setThemeColor1(e.target.value)}
                  placeholder="#5865F2"
                  className="flex-1 px-3 py-2 bg-[#0c0e12] border border-border rounded-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-muted-foreground mb-2">
                Secondary Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={themeColor2}
                  onChange={(e) => setThemeColor2(e.target.value)}
                  className="w-12 h-12 rounded cursor-pointer border border-border"
                />
                <input
                  type="text"
                  value={themeColor2}
                  onChange={(e) => setThemeColor2(e.target.value)}
                  placeholder="#EB459E"
                  className="flex-1 px-3 py-2 bg-[#0c0e12] border border-border rounded-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary uppercase"
                />
              </div>
            </div>
          </div>

          {/* Preset Colors */}
          <div>
            <p className="text-xs font-medium text-muted-foreground mb-2">Presets</p>
            <div className="flex flex-wrap gap-2">
              {[
                ["#5865F2", "#EB459E"], // Discord
                ["#FF6B6B", "#4ECDC4"], // Sunset
                ["#A8E6CF", "#FFDCB6"], // Pastel
                ["#7B68EE", "#FF1493"], // Neon
                ["#00D4FF", "#9D4EDD"], // Cyberpunk
                ["#FF6347", "#FFD700"], // Fire
                ["#20B2AA", "#4169E1"], // Ocean
                ["#32CD32", "#FFD700"], // Nature
              ].map((colors, index) => (
                <button
                  key={index}
                  onClick={() => {
                    setThemeColor1(colors[0]);
                    setThemeColor2(colors[1]);
                  }}
                  className="w-16 h-10 rounded border-2 border-border hover:border-primary transition-colors"
                  style={{
                    background: `linear-gradient(135deg, ${colors[0]} 0%, ${colors[1]} 100%)`
                  }}
                  title={`Preset ${index + 1}`}
                />
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Save Button */}
      <div className="pt-4">
        <Button
          onClick={handleSaveProfile}
          disabled={uploading}
          className="min-w-[120px]"
        >
          {uploading ? "Saving..." : "Save Changes"}
        </Button>
      </div>
    </div>
  );
}

// Privacy Tab
function PrivacyTab() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground mb-2">Privacy & Safety</h2>
        <p className="text-muted-foreground">Control who can interact with you</p>
      </div>
      <div className="text-muted-foreground">
        Privacy settings coming soon...
      </div>
    </div>
  );
}

// Notifications Tab
function NotificationsTab() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground mb-2">Notifications</h2>
        <p className="text-muted-foreground">Manage your notification preferences</p>
      </div>
      <div className="text-muted-foreground">
        Notification settings coming soon...
      </div>
    </div>
  );
}

// Appearance Tab
function AppearanceTab() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground mb-2">Appearance</h2>
        <p className="text-muted-foreground">Customize your app appearance</p>
      </div>
      <div className="text-muted-foreground">
        Appearance settings coming soon...
      </div>
    </div>
  );
}

