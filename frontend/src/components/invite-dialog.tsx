"use client";

import { useState, useEffect } from "react";
import { Copy, Check, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { inviteService } from "@/services/invite.service";
import { toast } from "sonner";

interface InviteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  serverId: string;
  serverName: string;
}

interface Invite {
  id: string;
  code: string;
  server_id: string;
  inviter_id: string;
  max_uses?: number;
  expires_at?: string;
  uses: number;
  created_at: string;
}

export function InviteDialog({ open, onOpenChange, serverId, serverName }: InviteDialogProps) {
  const [invites, setInvites] = useState<Invite[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      loadInvites();
    }
  }, [open, serverId]);

  const loadInvites = async () => {
    try {
      setLoading(true);
      const data = await inviteService.getInvites(serverId);
      setInvites(data);
    } catch (error) {
      console.error("Failed to load invites:", error);
      toast.error("Failed to load invites");
    } finally {
      setLoading(false);
    }
  };

  const createInvite = async () => {
    try {
      const newInvite = await inviteService.createInvite(serverId, {});
      setInvites([newInvite, ...invites]);
      toast.success("Invite created!");
      copyInviteLink(newInvite.code);
    } catch (error) {
      console.error("Failed to create invite:", error);
      toast.error("Failed to create invite");
    }
  };

  const copyInviteLink = async (code: string) => {
    const inviteLink = `${window.location.origin}/invite/${code}`;
    try {
      await navigator.clipboard.writeText(inviteLink);
      setCopiedCode(code);
      toast.success("Invite link copied!");
      setTimeout(() => setCopiedCode(null), 2000);
    } catch (error) {
      toast.error("Failed to copy link");
    }
  };

  const deleteInvite = async (code: string) => {
    try {
      await inviteService.deleteInvite(code);
      setInvites(invites.filter(inv => inv.code !== code));
      toast.success("Invite deleted");
    } catch (error) {
      console.error("Failed to delete invite:", error);
      toast.error("Failed to delete invite");
    }
  };

  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite friends to {serverName}</DialogTitle>
          <DialogDescription>
            Share an invite link to let people join your server
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Create new invite button */}
          <Button
            onClick={createInvite}
            disabled={loading}
            className="w-full"
            variant="default"
          >
            <UserPlus className="w-4 h-4 mr-2" />
            Create New Invite
          </Button>

          {/* Invites list */}
          {loading ? (
            <div className="text-center py-8 text-muted-foreground">
              Loading invites...
            </div>
          ) : invites.length > 0 ? (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">Active Invites</h3>
              {invites.map((invite) => (
                <div
                  key={invite.id}
                  className="flex items-center justify-between p-3 bg-[#0c0e12] rounded-lg border border-border"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-mono text-foreground truncate">
                      {invite.code}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {invite.uses} uses • Created {formatDate(invite.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 ml-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => copyInviteLink(invite.code)}
                      className="h-8 px-2"
                    >
                      {copiedCode === invite.code ? (
                        <Check className="w-4 h-4 text-green-500" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => deleteInvite(invite.code)}
                      className="h-8 px-2 text-red-500 hover:text-red-400"
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">
              No active invites. Create one to get started!
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

