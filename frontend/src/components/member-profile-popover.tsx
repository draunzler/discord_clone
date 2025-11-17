"use client";
import { X, Tag, Shield, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { User, Role } from "@/lib/types";
import { useEffect, useState, useRef } from "react";
import { roleService } from "@/services";
import { toast } from "sonner";

interface MemberProfilePopoverProps {
  member: User;
  serverId: string;
  anchorEl: HTMLElement | null;
  onClose: () => void;
}

export function MemberProfilePopover({ member, serverId, anchorEl, onClose }: MemberProfilePopoverProps) {
  const [isAnimating, setIsAnimating] = useState(false);
  const [roles, setRoles] = useState<Role[]>([]);
  const [memberRoles, setMemberRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const popoverRef = useRef<HTMLDivElement>(null);
  const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  useEffect(() => {
    setIsAnimating(true);
    loadRoles();
    loadMemberRoles();
    
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    
    const handleClickOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node) && 
          anchorEl && !anchorEl.contains(e.target as Node)) {
        onClose();
      }
    };
    
    window.addEventListener("keydown", handleEscape);
    document.addEventListener("mousedown", handleClickOutside);
    
    return () => {
      window.removeEventListener("keydown", handleEscape);
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [onClose, anchorEl]);

  const loadRoles = async () => {
    try {
      const rolesData = await roleService.getRoles(serverId);
      setRoles(rolesData);
    } catch (error) {
      console.error("Failed to load roles:", error);
      toast.error("Failed to load roles");
    } finally {
      setLoading(false);
    }
  };

  const loadMemberRoles = async () => {
    try {
      // Get server data to find member's roles
      const response = await fetch(`${API_URL}/api/servers/${serverId}`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });
      if (response.ok) {
        const server = await response.json();
        const roles = server.member_roles?.[member.id] || [];
        setMemberRoles(roles);
      }
    } catch (error) {
      console.error("Failed to load member roles:", error);
    }
  };

  const handleToggleRole = async (roleId: string) => {
    const hasRole = memberRoles.includes(roleId);
    
    try {
      if (hasRole) {
        await roleService.removeRole(serverId, roleId, member.id);
        setMemberRoles(prev => prev.filter(r => r !== roleId));
        toast.success("Role removed");
      } else {
        await roleService.assignRole(serverId, roleId, member.id);
        setMemberRoles(prev => [...prev, roleId]);
        toast.success("Role assigned");
      }
    } catch (error) {
      console.error("Failed to update role:", error);
      toast.error("Failed to update role");
    }
  };

  const theme1 = member.theme_colors?.[0] || "#5865F2";
  const theme2 = member.theme_colors?.[1] || "#EB459E";

  const bannerUrl = member.banner_url
    ? member.banner_url.startsWith('http')
      ? member.banner_url
      : `${API_URL}${member.banner_url}`
    : null;

  const avatarUrl = member.avatar_url
    ? member.avatar_url.startsWith('http')
      ? member.avatar_url
      : `${API_URL}${member.avatar_url}`
    : null;

  // Calculate popover position
  const getPopoverPosition = () => {
    if (!anchorEl) return { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' };
    
    const rect = anchorEl.getBoundingClientRect();
    const popoverWidth = 400;
    const gap = 16;
    
    // Position to the left of the member item
    return {
      top: `${rect.top}px`,
      left: `${rect.left - popoverWidth - gap}px`,
      maxHeight: 'calc(100vh - 100px)',
    };
  };

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 z-40"
        onClick={onClose}
      />
      
      {/* Popover */}
      <div 
        ref={popoverRef}
        className={`fixed z-50 transition-all duration-200 ${
          isAnimating ? 'opacity-100 scale-100' : 'opacity-0 scale-95'
        }`}
        style={{ width: '400px', ...getPopoverPosition(), borderRadius: '12px', overflow: 'hidden' }}
      >
        <div className="rounded-xl shadow-2xl overflow-y-auto border border-border b-2"
          style={{
            maxHeight: 'calc(100vh - 100px)',
            background: `
              linear-gradient(rgba(0,0,0,0.75), rgba(0,0,0,0.75)),
              linear-gradient(135deg, ${theme1} 0%, ${theme2} 100%)
            `
          }}
        >
          {/* Close Button */}
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="absolute top-4 right-4 z-10 bg-black/50 hover:bg-black/70 text-white rounded-full"
          >
            <X className="w-5 h-5" />
          </Button>

          {/* Banner Section with Theme Gradient */}
          <div 
            className="relative h-32 overflow-hidden"
            style={{
              background: bannerUrl 
                ? 'transparent'
                : `#161921`
            }}
          >
            {bannerUrl && (
              <img
                src={bannerUrl}
                alt="Banner"
                className="w-full h-full object-cover"
              />
            )}
            
            {/* Gradient Overlay on Banner */}
            {bannerUrl && (
              <div 
                className="absolute inset-0 opacity-30"
              />
            )}
          </div>

          {/* Profile Content */}
          <div className="p-4">
            {/* Avatar - positioned to overlap banner */}
            <div 
              className="relative -mt-16 mb-4 w-24 h-24 rounded-full border-4 overflow-hidden"
              style={{
                borderColor: theme1,
                boxShadow: `0 0 20px ${theme1}40`
              }}
            >
              {avatarUrl ? (
                <img
                  src={avatarUrl}
                  alt={member.username}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div 
                  className="w-full h-full flex items-center justify-center text-3xl font-bold text-white"
                  style={{
                    background: `linear-gradient(135deg, ${theme1} 0%, ${theme2} 100%)`
                  }}
                >
                  {member.username.charAt(0).toUpperCase()}
                </div>
              )}
            </div>

            {/* User Info Section with Theme Card */}
            <div 
              className="rounded-lg p-4 mb-4"
              style={{
                background: `linear-gradient(135deg, ${theme1}15 0%, ${theme2}15 100%)`,
                border: `1px solid ${theme1}30`
              }}
            >
              {/* Username */}
              <h2 className="text-2xl font-bold text-foreground mb-1">
                {member.username}
              </h2>

              {/* Pronouns */}
              {member.pronouns && (
                <div className="text-sm text-muted-foreground mb-2">
                  {member.pronouns}
                </div>
              )}

              {/* Status */}
              <div className="flex items-center gap-2 mb-3">
                <div 
                  className={`w-3 h-3 rounded-full ${
                    member.status === 'online' ? 'bg-green-500' :
                    member.status === 'idle' ? 'bg-yellow-500' :
                    member.status === 'dnd' ? 'bg-red-500' :
                    'bg-gray-500'
                  }`}
                />
                <span className="text-sm capitalize text-muted-foreground">
                  {member.status || 'offline'}
                </span>
              </div>

              {/* Bio */}
              {member.bio && (
                <div className="mb-3">
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase mb-1">
                    About Me
                  </h3>
                  <p className="text-sm text-foreground whitespace-pre-wrap break-words">
                    {member.bio}
                  </p>
                </div>
              )}

              {/* Tags */}
              {member.tags && member.tags.length > 0 && (
                <div>
                  <h3 className="text-xs font-semibold text-muted-foreground uppercase mb-2 flex items-center gap-1">
                    <Tag className="w-3 h-3" />
                    Tags
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {member.tags.map((tag, index) => (
                      <span
                        key={index}
                        className="px-2 py-1 text-xs rounded-full font-medium"
                        style={{
                          background: `linear-gradient(135deg, ${theme1}20 0%, ${theme2}20 100%)`,
                          border: `1px solid ${theme1}40`,
                          color: theme1
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Member Since */}
            <div className="text-xs text-muted-foreground mb-4">
              Member since {new Date(member.created_at).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                year: 'numeric'
              })}
            </div>

            {/* Roles Section */}
            <div className="border-t border-border pt-4">
              <h3 className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                <Shield className="w-4 h-4" />
                Roles
              </h3>
              
              {loading ? (
                <div className="flex items-center justify-center py-4">
                  <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                </div>
              ) : roles.length === 0 ? (
                <p className="text-sm text-muted-foreground">No roles available</p>
              ) : (
                <div className="space-y-2">
                  {roles.map((role) => {
                    const hasRole = memberRoles.includes(role.id);
                    return (
                      <div
                        key={role.id}
                        onClick={() => handleToggleRole(role.id)}
                        className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-colors ${
                          hasRole 
                            ? 'bg-primary/20 border border-primary/40' 
                            : 'bg-[#0c0e12] hover:bg-[#1a1d29] border border-border'
                        }`}
                      >
                  {/* Show member's current roles as badges */}
                  {memberRoles.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No roles assigned</p>
                  ) : (
                    memberRoles.map((roleId) => {
                      const role = roles.find(r => r.id === roleId);
                      if (!role) return null;
                      
                      return (
                        <div
                          key={role.id}
                          className="flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium transition-all hover:opacity-80"
                          style={{
                            backgroundColor: `${role.color}20`,
                            border: `1px solid ${role.color}40`,
                            color: role.color
                          }}
                        >
                          <Shield className="w-3 h-3" />
                          <span>{role.name}</span>
                          <button
                            onClick={() => handleToggleRole(role.id)}
                            className="ml-1 hover:bg-black/20 rounded-full p-0.5 transition-colors"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      );
                    })
                  )}
                  
                  {/* Show available roles that can be added */}
                  {roles
                    .filter(role => !memberRoles.includes(role.id))
                    .map((role) => (
                      <button
                        key={role.id}
                        onClick={() => handleToggleRole(role.id)}
                        className="flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium transition-all hover:opacity-80 border border-dashed"
                        style={{
                          backgroundColor: `${role.color}10`,
                          borderColor: `${role.color}30`,
                          color: `${role.color}80`
                        }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>{role.name}</span>
                      </button>
                    ))
                  }
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

