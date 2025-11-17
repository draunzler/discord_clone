"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ServerCog, UserPlus, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { inviteService } from "@/services/invite.service";
import { buildService } from "@/services";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";

interface CreateServerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onServerCreated: (serverName: string) => Promise<void>;
}

type View = "choose" | "create" | "create-ai" | "join";

export function CreateServerDialog({ open, onOpenChange, onServerCreated }: CreateServerDialogProps) {
  const [view, setView] = useState<View>("choose");
  const [serverName, setServerName] = useState("");
  const [aiPrompt, setAiPrompt] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleClose = () => {
    onOpenChange(false);
    // Reset state after animation completes
    setTimeout(() => {
      setView("choose");
      setServerName("");
      setAiPrompt("");
      setInviteCode("");
      setLoading(false);
    }, 200);
  };

  const handleCreateServer = async () => {
    if (!serverName.trim()) {
      toast.error("Please enter a server name");
      return;
    }

    try {
      setLoading(true);
      await onServerCreated(serverName);
      handleClose();
    } catch (error) {
      console.error("Failed to create server:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleCreateServerWithAI = async () => {
    if (!aiPrompt.trim()) {
      toast.error("Please enter a description for your server");
      return;
    }

    try {
      setLoading(true);
      toast.loading("Building your server with AI...", { id: "ai-server-creation" });
      
      const result = await buildService.buildFromPrompt(aiPrompt.trim());
      
      if (result.success && result.created_server_id) {
        toast.success(result.message, { id: "ai-server-creation" });
        
        // Reload servers to show the new server in sidebar
        // Use a small delay to ensure backend has finished
        setTimeout(() => {
          window.location.href = `/channels/${result.created_server_id}`;
        }, 500);
        
        handleClose();
      } else {
        toast.error(result.message || "Failed to create server", { id: "ai-server-creation" });
      }
    } catch (err: any) {
      console.error("Failed to create server with AI:", err);
      toast.error(err?.response?.data?.detail || "Failed to create server with AI", { id: "ai-server-creation" });
    } finally {
      setLoading(false);
    }
  };

  const handleJoinServer = async () => {
    if (!inviteCode.trim()) {
      toast.error("Please enter an invite code");
      return;
    }

    try {
      setLoading(true);
      const server = await inviteService.acceptInvite(inviteCode.trim());
      toast.success(`Joined ${server.name}!`);
      router.push(`/channels/${server.id}`);
      handleClose();
    } catch (err: any) {
      console.error("Failed to join server:", err);
      toast.error(err.detail || "Failed to join server");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-md">
        {view === "choose" && (
          <>
            <DialogHeader>
              <DialogTitle>Create or Join a Server</DialogTitle>
              <DialogDescription>
                Create your own server or join an existing one with an invite
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-3 py-4">
              <Button
                variant="outline"
                className="w-full h-auto py-6 flex flex-col items-center gap-2 hover:bg-[#161921] transition-colors"
                onClick={() => setView("create")}
              >
                <div className="w-12 h-12 rounded-full bg-primary flex items-center justify-center">
                  <ServerCog className="w-6 h-6 text-white" />
                </div>
                <div className="text-center">
                  <p className="font-semibold text-foreground">Create My Own</p>
                  <p className="text-xs text-muted-foreground">Start a new community</p>
                </div>
              </Button>

              <Button
                variant="outline"
                className="w-full h-auto py-6 flex flex-col items-center gap-2 hover:bg-[#161921] transition-colors relative overflow-hidden group"
                onClick={() => setView("create-ai")}
              >
                <div className="absolute inset-0 bg-gradient-to-r from-purple-600/10 via-pink-600/10 to-blue-600/10 opacity-0 group-hover:opacity-100 transition-opacity" />
                <div className="w-12 h-12 rounded-full bg-gradient-to-r from-purple-600 to-pink-600 flex items-center justify-center relative">
                  <Sparkles className="w-6 h-6 text-white" />
                </div>
                <div className="text-center relative">
                  <p className="font-semibold text-foreground flex items-center gap-1.5 justify-center">
                    Create with AI
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0">NEW</Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">Let AI build your server</p>
                </div>
              </Button>

              <Button
                variant="outline"
                className="w-full h-auto py-6 flex flex-col items-center gap-2 hover:bg-[#161921] transition-colors"
                onClick={() => setView("join")}
              >
                <div className="w-12 h-12 rounded-full bg-green-600 flex items-center justify-center">
                  <UserPlus className="w-6 h-6 text-white" />
                </div>
                <div className="text-center">
                  <p className="font-semibold text-foreground">Join a Server</p>
                  <p className="text-xs text-muted-foreground">Use an invite code</p>
                </div>
              </Button>
            </div>
          </>
        )}

        {view === "create" && (
          <>
            <DialogHeader>
              <DialogTitle>Create Your Server</DialogTitle>
              <DialogDescription>
                Give your server a name to get started. You can always change it later.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="server-name">Server Name</Label>
                <Input
                  id="server-name"
                  placeholder="My Awesome Server"
                  value={serverName}
                  onChange={(e) => setServerName(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleCreateServer()}
                  autoFocus
                  disabled={loading}
                />
              </div>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setView("choose")}
                  disabled={loading}
                  className="flex-1"
                >
                  Back
                </Button>
                <Button
                  onClick={handleCreateServer}
                  disabled={loading || !serverName.trim()}
                  className="flex-1"
                >
                  {loading ? "Creating..." : "Create Server"}
                </Button>
              </div>
            </div>
          </>
        )}

        {view === "create-ai" && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-purple-500" />
                Create Server with AI
              </DialogTitle>
              <DialogDescription>
                Describe your server and let AI build it for you with roles, categories, and channels
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="ai-prompt">What kind of server do you want?</Label>
                <Input
                  id="ai-prompt"
                  placeholder="e.g., A gaming community for FPS players with roles and voice channels"
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleCreateServerWithAI()}
                  autoFocus
                  disabled={loading}
                  className="min-h-[60px]"
                />
                <p className="text-xs text-muted-foreground">
                  💡 Be specific! Include server type, roles, and channel categories you want
                </p>
              </div>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setView("choose")}
                  disabled={loading}
                  className="flex-1"
                >
                  Back
                </Button>
                <Button
                  onClick={handleCreateServerWithAI}
                  disabled={loading || !aiPrompt.trim()}
                  className="flex-1 bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700"
                >
                  {loading ? "Building..." : "✨ Build with AI"}
                </Button>
              </div>
            </div>
          </>
        )}

        {view === "join" && (
          <>
            <DialogHeader>
              <DialogTitle>Join a Server</DialogTitle>
              <DialogDescription>
                Enter an invite code to join an existing server
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="invite-code">Invite Code</Label>
                <Input
                  id="invite-code"
                  placeholder="abc123xyz"
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleJoinServer()}
                  autoFocus
                  disabled={loading}
                />
                <p className="text-xs text-muted-foreground">
                  Invites look like: abc123xyz
                </p>
              </div>

              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setView("choose")}
                  disabled={loading}
                  className="flex-1"
                >
                  Back
                </Button>
                <Button
                  onClick={handleJoinServer}
                  disabled={loading || !inviteCode.trim()}
                  className="flex-1"
                >
                  {loading ? "Joining..." : "Join Server"}
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

