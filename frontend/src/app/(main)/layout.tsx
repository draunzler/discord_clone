"use client";

import { ServerSidebar } from "@/components/server-sidebar";
import { ChannelSidebar } from "@/components/channel-sidebar";
import { DMSidebar } from "@/components/dm-sidebar";
import { ServerSettings } from "@/components/server-settings";
import { UserSettings } from "@/components/user-settings";
import { CalendarView } from "@/components/calendar-view";
import { CalendarProvider } from "@/contexts/calendar-context";
import { AuthGuard } from "@/components/auth-guard";
import { useEffect, useState } from "react";
import { useApp } from "@/contexts/app-context";
import { useParams, usePathname } from "next/navigation";

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { setCurrentServer, servers, currentServer } = useApp();
  const params = useParams();
  const pathname = usePathname();
  const serverId = (params?.serverId as string) || null;
  const [showSettings, setShowSettings] = useState(false);
  const [showUserSettings, setShowUserSettings] = useState(false);
  const [showCalendar, setShowCalendar] = useState(false);
  
  // Determine if we're in DM mode
  const isDMMode = serverId === "@me" || pathname.startsWith("/channels/@me") || pathname.startsWith("/direct-messages");
  
  // Determine if we're on Spotify or YouTube page
  const isSpotifyPage = pathname.startsWith("/spotify");
  const isYouTubePage = pathname.startsWith("/youtube");

  useEffect(() => {
    if (serverId && serverId !== "@me" && servers.length > 0) {
      const server = servers.find(s => s.id === serverId);
      if (server) {
        setCurrentServer(server);
      }
    } else {
      setCurrentServer(null);
    }
  }, [serverId, servers]);

  return (
    <AuthGuard requireAuth={true}>
      <div className="h-screen flex overflow-hidden">
        {/* Show calendar if enabled */}
        {showCalendar ? (
          <CalendarView onClose={() => setShowCalendar(false)} />
        ) : /* Show user settings if enabled */
        showUserSettings ? (
          <UserSettings onClose={() => setShowUserSettings(false)} />
        ) : /* Show server settings view if enabled */
        showSettings && currentServer ? (
          <ServerSettings
            serverId={currentServer.id}
            serverName={currentServer.name}
            onClose={() => setShowSettings(false)}
          />
        ) : (
          <CalendarProvider onOpenCalendar={() => setShowCalendar(true)}>
            {/* Server list sidebar */}
            <ServerSidebar />
            
            {/* Conditionally render DM sidebar, Channel sidebar, or hide for Spotify/YouTube */}
            {!isSpotifyPage && !isYouTubePage && (
              isDMMode ? (
                <DMSidebar 
                  onOpenUserSettings={() => setShowUserSettings(true)}
                  onOpenCalendar={() => setShowCalendar(true)}
                />
              ) : (
                <ChannelSidebar 
                  onOpenSettings={() => setShowSettings(true)} 
                  onOpenUserSettings={() => setShowUserSettings(true)}
                  onOpenCalendar={() => setShowCalendar(true)}
                />
              )
            )}
            
            {/* Main content area */}
            <main className="flex-1 flex flex-col overflow-hidden">
              {children}
            </main>
          </CalendarProvider>
        )}
      </div>
    </AuthGuard>
  );
}

