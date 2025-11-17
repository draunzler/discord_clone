"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { wsClient } from "@/lib/websocket";
import { MemberProfilePopover } from "@/components/member-profile-popover";
import type { User } from "@/lib/types";
import { getHighestRoleColor, Role } from "@/lib/utils";

interface MemberSidebarProps {
  serverId: string;
}

export function MemberSidebar({ serverId }: MemberSidebarProps) {
  const [members, setMembers] = useState<User[]>([]);
  const [selectedMember, setSelectedMember] = useState<User | null>(null);
  const [anchorElement, setAnchorElement] = useState<HTMLElement | null>(null);
  const [serverRoles, setServerRoles] = useState<Role[]>([]);
  const [memberRoles, setMemberRoles] = useState<Record<string, string[]>>({});

  useEffect(() => {
    // Don't load members for @me (Direct Messages)
    if (serverId === "@me") {
      setMembers([]);
      return;
    }

    loadMembers();
    loadServerRolesAndMemberRoles();

    // Listen for user status updates
    const handleUserStatus = (data: any) => {
      setMembers((prev) =>
        prev.map((m) =>
          m.id === data.user_id ? { ...m, status: data.status } : m
        )
      );
    };

    wsClient.on("user_status", handleUserStatus);

    return () => {
      wsClient.off("user_status", handleUserStatus);
    };
  }, [serverId]);

  const loadMembers = async () => {
    // Don't load members for @me (Direct Messages)
    if (serverId === "@me") {
      return;
    }

    try {
      const serverMembers: User[] = await api.getServerMembers(serverId);
      setMembers(serverMembers);
    } catch (error) {
      console.error("Failed to load members:", error);
    }
  };

  const loadServerRolesAndMemberRoles = async () => {
    if (serverId === "@me") return;
    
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

  const getStatusColor = (status: string) => {
    switch (status) {
      case "online":
        return "bg-green-500";
      case "idle":
        return "bg-yellow-500";
      case "dnd":
        return "bg-red-500";
      default:
        return "bg-gray-500";
    }
  };

  const onlineMembers = members.filter((m) => m.status !== "offline");
  const offlineMembers = members.filter((m) => m.status === "offline");
  
  const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  const handleMemberClick = (member: User, event: React.MouseEvent<HTMLDivElement>) => {
    setSelectedMember(member);
    setAnchorElement(event.currentTarget);
  };

  return (
    <>
      <div className="w-60 bg-[#161921] flex flex-col overflow-y-auto">
      <div className="p-4">
        {/* Online members */}
        {onlineMembers.length > 0 && (
          <div className="mb-4">
            <h3 className="text-xs font-semibold text-muted-foreground mb-2">
              ONLINE — {onlineMembers.length}
            </h3>
            <div className="space-y-1">
              {onlineMembers.map((member) => (
                <div
                  key={member.id}
                  onClick={(e) => handleMemberClick(member, e)}
                  className="flex items-center px-2 py-1 rounded hover:bg-[#101218] cursor-pointer group transition-colors"
                >
                  <div className="relative mr-3">
                    {member.avatar_url ? (
                      <img
                        src={
                          member.avatar_url.startsWith('http')
                            ? member.avatar_url
                            : `${API_URL}${member.avatar_url}`
                        }
                        alt={member.username}
                        className="w-8 h-8 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-xs font-semibold">
                        {member.username.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div
                      className={`absolute bottom-0 right-0 w-3 h-3 ${getStatusColor(
                        member.status || "offline"
                      )} rounded-full border-2 border-[#161921]`}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div 
                      className="text-sm font-medium truncate"
                      style={{
                        color: getHighestRoleColor(memberRoles[member.id] || [], serverRoles) || undefined
                      }}
                    >
                      {member.username}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Offline members */}
        {offlineMembers.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold text-muted-foreground mb-2">
              OFFLINE — {offlineMembers.length}
            </h3>
            <div className="space-y-1">
              {offlineMembers.map((member) => (
                <div
                  key={member.id}
                  onClick={(e) => handleMemberClick(member, e)}
                  className="flex items-center px-2 py-1 rounded hover:bg-[#101218] cursor-pointer group transition-colors opacity-50"
                >
                  <div className="relative mr-3">
                    {member.avatar_url ? (
                      <img
                        src={
                          member.avatar_url.startsWith('http')
                            ? member.avatar_url
                            : `${API_URL}${member.avatar_url}`
                        }
                        alt={member.username}
                        className="w-8 h-8 rounded-full object-cover"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-xs font-semibold">
                        {member.username.charAt(0).toUpperCase()}
                      </div>
                    )}
                    <div
                      className={`absolute bottom-0 right-0 w-3 h-3 ${getStatusColor(
                        member.status || "offline"
                      )} rounded-full border-2 border-[#161921]`}
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div 
                      className="text-sm font-medium truncate"
                      style={{
                        color: getHighestRoleColor(memberRoles[member.id] || [], serverRoles) || undefined
                      }}
                    >
                      {member.username}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {members.length === 0 && (
          <div className="text-sm text-muted-foreground text-center py-4">
            No members found
          </div>
        )}
      </div>
    </div>
    
    {/* Member Profile Popover */}
    {selectedMember && (
      <MemberProfilePopover
        member={selectedMember}
        serverId={serverId}
        anchorEl={anchorElement}
        onClose={() => {
          setSelectedMember(null);
          setAnchorElement(null);
        }}
      />
    )}
  </>
  );
}
