"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { inviteService } from "@/services/invite.service";
import { toast } from "sonner";
import { UserPlus, Loader2 } from "lucide-react";

export default function InvitePage() {
  const params = useParams();
  const router = useRouter();
  const inviteCode = params?.code as string;
  
  const [loading, setLoading] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAcceptInvite = async () => {
    try {
      setAccepting(true);
      const server = await inviteService.acceptInvite(inviteCode);
      toast.success(`Joined ${server.name}!`);
      router.push(`/channels/${server.id}`);
    } catch (err: any) {
      console.error("Failed to accept invite:", err);
      const errorMessage = err.detail || "Failed to join server";
      setError(errorMessage);
      toast.error(errorMessage);
    } finally {
      setAccepting(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen bg-[#1e1f28]">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl font-bold">
            You've been invited to join a server!
          </CardTitle>
          <CardDescription>
            Click the button below to accept the invite and join
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error && (
            <div className="p-3 bg-red-500/10 border border-red-500/50 rounded-lg">
              <p className="text-sm text-red-500">{error}</p>
            </div>
          )}

          <div className="space-y-3">
            <Button
              onClick={handleAcceptInvite}
              disabled={accepting}
              className="w-full"
              size="lg"
            >
              {accepting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Joining...
                </>
              ) : (
                <>
                  <UserPlus className="w-4 h-4 mr-2" />
                  Accept Invite
                </>
              )}
            </Button>

            <Button
              variant="outline"
              onClick={() => router.push("/channels/@me")}
              disabled={accepting}
              className="w-full"
            >
              Back to Home
            </Button>
          </div>

          <div className="text-center">
            <p className="text-xs text-muted-foreground">
              Invite Code: <span className="font-mono">{inviteCode}</span>
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

