"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/auth-context";

interface AuthGuardProps {
  children: React.ReactNode;
  requireAuth?: boolean; // true = must be logged in, false = must be logged out
}

export function AuthGuard({ children, requireAuth = true }: AuthGuardProps) {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      if (requireAuth && !user) {
        // User must be authenticated but isn't
        router.push("/login");
      } else if (!requireAuth && user) {
        // User must not be authenticated but is
        router.push("/channels/@me");
      }
    }
  }, [user, isLoading, requireAuth, router]);

  // Show loading state while checking authentication
  if (isLoading) {
    return (
      <div className="h-screen flex items-center justify-center bg-gradient-to-br from-[#0c0e12] via-[#101218] to-[#161921]">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // If requireAuth is true and no user, don't render (redirect happening)
  if (requireAuth && !user) {
    return null;
  }

  // If requireAuth is false and user exists, don't render (redirect happening)
  if (!requireAuth && user) {
    return null;
  }

  return <>{children}</>;
}

