"use client";

import { AuthGuard } from "@/components/auth-guard";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGuard requireAuth={false}>
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#0c0e12] via-[#101218] to-[#161921] p-4">
        <div className="w-full max-w-md">
          {children}
        </div>
      </div>
    </AuthGuard>
  );
}

