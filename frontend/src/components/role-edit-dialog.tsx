"use client";
import { Button } from "@/components/ui/button";
import { X, Info } from "lucide-react";
import { useState, useEffect } from "react";
import { toast } from "sonner";
import type { Role, RolePermissions } from "@/lib/types";

interface RoleEditDialogProps {
  serverId: string;
  role?: Role | null;
  onClose: () => void;
}

const permissionCategories = [
  {
    name: "Server-Wide Permissions",
    permissions: [
      { key: "administrator", label: "Administrator", description: "Bypass all permissions (super user)" },
      { key: "manage_server", label: "Manage Server", description: "Edit server settings, name, icon, etc." },
      { key: "manage_roles", label: "Manage Roles", description: "Create, edit, delete roles" },
      { key: "manage_channels", label: "Manage Channels", description: "Create, edit, delete channels" },
      { key: "manage_messages", label: "Manage Messages", description: "Delete or pin others' messages" },
      { key: "manage_nicknames", label: "Manage Nicknames", description: "Change other users' nicknames" },
      { key: "kick_members", label: "Kick Members", description: "Kick users from server" },
      { key: "ban_members", label: "Ban Members", description: "Ban/unban users" },
      { key: "view_audit_log", label: "View Audit Log", description: "See server logs for moderation actions" },
      { key: "invite_others", label: "Create Invites", description: "Create invite links" },
    ],
  },
  {
    name: "Voice/Stage Permissions",
    permissions: [
      { key: "connect_vc", label: "Connect", description: "Join voice channels" },
      { key: "speak", label: "Speak", description: "Talk in voice channels" },
      { key: "mute_members", label: "Mute Members", description: "Mute others in voice" },
      { key: "deafen_members", label: "Deafen Members", description: "Server-deafen others" },
      { key: "move_members", label: "Move Members", description: "Move users between VCs" },
      { key: "stream", label: "Stream", description: "Share screen/stream in VC" },
      { key: "priority_speaker", label: "Priority Speaker", description: "Priority volume in VC" },
    ],
  },
  {
    name: "Text Permissions",
    permissions: [
      { key: "send_messages", label: "Send Messages", description: "Send messages in text channels" },
      { key: "mention_everyone", label: "Mention @everyone", description: "Tag @everyone / @here" },
      { key: "mention_roles", label: "Mention Roles", description: "Tag specific roles" },
      { key: "embed_links", label: "Embed Links", description: "Send embeds (rich previews)" },
      { key: "attach_files", label: "Attach Files", description: "Send files/images" },
      { key: "use_external_emojis", label: "Use External Emojis", description: "Use emojis from other servers" },
      { key: "reactions_add", label: "Add Reactions", description: "Add reactions to messages" },
    ],
  },
  {
    name: "Visibility Permissions",
    permissions: [
      { key: "view_channel", label: "View Channels", description: "Read messages/see channel exists" },
      { key: "read_message_history", label: "Read Message History", description: "Scroll back in chat history" },
    ],
  },
  {
    name: "Advanced Permissions",
    permissions: [
      { key: "manage_events", label: "Manage Events", description: "Create/edit/delete events" },
      { key: "moderate_members", label: "Moderate Members", description: "Timeout users for X minutes" },
      { key: "use_application_commands", label: "Use Slash Commands", description: "Use application commands" },
      { key: "use_voice_activation", label: "Voice Activation", description: "Speak without push-to-talk" },
    ],
  },
];

const defaultPermissions: RolePermissions = {
  administrator: false,
  manage_server: false,
  manage_roles: false,
  manage_channels: false,
  manage_messages: false,
  manage_nicknames: false,
  kick_members: false,
  ban_members: false,
  view_audit_log: false,
  invite_others: false,
  connect_vc: true,
  speak: true,
  mute_members: false,
  deafen_members: false,
  move_members: false,
  stream: true,
  send_messages: true,
  mention_everyone: false,
  mention_roles: true,
  embed_links: true,
  attach_files: true,
  use_external_emojis: true,
  reactions_add: true,
  view_channel: true,
  read_message_history: true,
  manage_events: false,
  priority_speaker: false,
  moderate_members: false,
  use_application_commands: true,
  use_voice_activation: true,
};

export function RoleEditDialog({ serverId, role, onClose }: RoleEditDialogProps) {
  const [name, setName] = useState(role?.name || "");
  const [color, setColor] = useState(role?.color || "#99AAB5");
  const [position, setPosition] = useState(role?.position || 0);
  const [mentionable, setMentionable] = useState(role?.mentionable ?? true);
  const [permissions, setPermissions] = useState<RolePermissions>(
    role?.permissions || defaultPermissions
  );
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [onClose]);

  const togglePermission = (key: string) => {
    setPermissions((prev) => ({
      ...prev,
      [key]: !prev[key as keyof RolePermissions],
    }));
  };

  const handleSave = async () => {
    if (!name.trim()) {
      toast.error("Role name is required");
      return;
    }

    try {
      setSaving(true);
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      const endpoint = role
        ? `${API_URL}/api/servers/${serverId}/roles/${role.id}`
        : `${API_URL}/api/servers/${serverId}/roles`;
      
      const method = role ? "PATCH" : "POST";
      
      const response = await fetch(endpoint, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          name: name.trim(),
          color,
          position,
          mentionable,
          permissions,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.detail || "Failed to save role");
      }

      toast.success(role ? "Role updated successfully!" : "Role created successfully!");
      onClose();
    } catch (error: any) {
      console.error("Error saving role:", error);
      toast.error(error.message || "Failed to save role");
    } finally {
      setSaving(false);
    }
  };

  const presetColors = [
    "#99AAB5", "#1ABC9C", "#2ECC71", "#3498DB", "#9B59B6", 
    "#E91E63", "#F1C40F", "#E67E22", "#E74C3C", "#95A5A6",
    "#607D8B", "#11806A", "#1F8B4C", "#206694", "#71368A",
    "#AD1457", "#C27C0E", "#A84300", "#992D22", "#979C9F"
  ];

  return (
    <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-[9999] p-4">
      <div className="bg-[#161921] rounded-lg w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-border">
          <h2 className="text-xl font-semibold text-foreground">
            {role ? "Edit Role" : "Create Role"}
          </h2>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6">
          <div className="space-y-6">
            {/* Basic Settings */}
            <div className="bg-[#0c0e12] rounded-lg p-6">
              <h3 className="text-lg font-semibold text-foreground mb-4">Basic Settings</h3>
              
              <div className="space-y-4">
                {/* Role Name */}
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">
                    Role Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Enter role name"
                    maxLength={50}
                    className="w-full px-3 py-2 bg-[#161921] border border-border rounded-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                {/* Role Color */}
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">
                    Role Color
                  </label>
                  <div className="flex items-center gap-3 mb-3">
                    <input
                      type="color"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      className="w-16 h-10 rounded cursor-pointer"
                    />
                    <input
                      type="text"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      placeholder="#99AAB5"
                      className="flex-1 px-3 py-2 bg-[#161921] border border-border rounded-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary uppercase"
                    />
                    <div 
                      className="px-4 py-2 rounded font-medium"
                      style={{ backgroundColor: color, color: "#fff" }}
                    >
                      Preview
                    </div>
                  </div>
                  
                  {/* Preset Colors */}
                  <div className="grid grid-cols-10 gap-2">
                    {presetColors.map((presetColor) => (
                      <button
                        key={presetColor}
                        onClick={() => setColor(presetColor)}
                        className={`w-8 h-8 rounded cursor-pointer transition-transform hover:scale-110 ${
                          color === presetColor ? "ring-2 ring-white" : ""
                        }`}
                        style={{ backgroundColor: presetColor }}
                        title={presetColor}
                      />
                    ))}
                  </div>
                </div>

                {/* Position */}
                <div>
                  <label className="block text-sm font-medium text-muted-foreground mb-2">
                    Position (Higher = More Important)
                  </label>
                  <input
                    type="number"
                    value={position}
                    onChange={(e) => setPosition(parseInt(e.target.value) || 0)}
                    min={0}
                    className="w-full px-3 py-2 bg-[#161921] border border-border rounded-md text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                {/* Mentionable */}
                <div className="flex items-center gap-3">
                  <input
                    type="checkbox"
                    id="mentionable"
                    checked={mentionable}
                    onChange={(e) => setMentionable(e.target.checked)}
                    className="w-4 h-4 rounded"
                  />
                  <label htmlFor="mentionable" className="text-sm text-foreground cursor-pointer">
                    Allow anyone to @mention this role
                  </label>
                </div>
              </div>
            </div>

            {/* Permissions */}
            <div className="bg-[#0c0e12] rounded-lg p-6">
              <div className="flex items-start gap-2 mb-4">
                <h3 className="text-lg font-semibold text-foreground">Permissions</h3>
                <Info className="w-4 h-4 text-muted-foreground mt-1" />
              </div>
              
              {permissions.administrator && (
                <div className="mb-4 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-md">
                  <p className="text-sm text-yellow-500">
                    ⚠️ Administrator role has all permissions and bypasses all checks.
                  </p>
                </div>
              )}

              <div className="space-y-6">
                {permissionCategories.map((category) => (
                  <div key={category.name}>
                    <h4 className="text-sm font-semibold text-muted-foreground uppercase mb-3">
                      {category.name}
                    </h4>
                    <div className="space-y-2">
                      {category.permissions.map((perm) => (
                        <div
                          key={perm.key}
                          className="flex items-start gap-3 p-3 bg-[#161921] rounded hover:bg-[#1a1d29] transition-colors"
                        >
                          <input
                            type="checkbox"
                            id={perm.key}
                            checked={permissions[perm.key as keyof RolePermissions] || false}
                            onChange={() => togglePermission(perm.key)}
                            disabled={permissions.administrator && perm.key !== "administrator"}
                            className="mt-1 w-4 h-4 rounded"
                          />
                          <label htmlFor={perm.key} className="flex-1 cursor-pointer">
                            <div className="text-sm font-medium text-foreground">
                              {perm.label}
                            </div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {perm.description}
                            </div>
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 p-6 border-t border-border">
          <Button variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button variant="default" onClick={handleSave} disabled={saving || !name.trim()}>
            {saving ? "Saving..." : role ? "Save Changes" : "Create Role"}
          </Button>
        </div>
      </div>
    </div>
  );
}


