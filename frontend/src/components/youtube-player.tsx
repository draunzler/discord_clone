"use client";

import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/auth-context";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Volume2,
  VolumeX,
  Search,
  List,
  Heart,
  LogOut,
  Loader2,
  Home
} from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";

interface Video {
  id: { videoId: string } | string;
  snippet: {
    title: string;
    thumbnails: {
      medium: { url: string };
      high: { url: string };
    };
    channelTitle: string;
    description: string;
  };
}

interface Playlist {
  id: string;
  snippet: {
    title: string;
    thumbnails: {
      medium: { url: string };
    };
  };
  contentDetails: {
    itemCount: number;
  };
}

export function YouTubePlayer() {
  const { user } = useAuth();
  const router = useRouter();
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [currentVideoId, setCurrentVideoId] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(50);
  const [isMuted, setIsMuted] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Video[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [currentPlaylist, setCurrentPlaylist] = useState<Video[]>([]);
  const [view, setView] = useState<"home" | "search" | "playlists" | "liked">("home");
  const [loadingSearch, setLoadingSearch] = useState(false);
  const playerRef = useRef<any>(null);
  const [playerReady, setPlayerReady] = useState(false);

  useEffect(() => {
    checkConnection();
    loadYouTubeAPI();

    // Check if we're returning from OAuth callback
    const params = new URLSearchParams(window.location.search);
    if (params.get("connected") === "true") {
      toast.success("Successfully connected to YouTube!");
      // Remove the query parameter
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  const loadYouTubeAPI = () => {
    // Load YouTube IFrame API
    if (!(window as any).YT) {
      const tag = document.createElement("script");
      tag.src = "https://www.youtube.com/iframe_api";
      const firstScriptTag = document.getElementsByTagName("script")[0];
      firstScriptTag.parentNode?.insertBefore(tag, firstScriptTag);

      (window as any).onYouTubeIframeAPIReady = () => {
        console.log("✅ YouTube IFrame API Ready");
        setPlayerReady(true);
      };
    } else {
      setPlayerReady(true);
    }
  };

  useEffect(() => {
    if (playerReady && !playerRef.current) {
      playerRef.current = new (window as any).YT.Player("youtube-player", {
        height: "100%",
        width: "100%",
        playerVars: {
          autoplay: 0,
          controls: 0,
          modestbranding: 1,
          rel: 0
        },
        events: {
          onReady: () => {
            console.log("✅ YouTube Player Ready");
            playerRef.current.setVolume(volume);
          },
          onStateChange: (event: any) => {
            if (event.data === (window as any).YT.PlayerState.PLAYING) {
              setIsPlaying(true);
            } else if (event.data === (window as any).YT.PlayerState.PAUSED) {
              setIsPlaying(false);
            } else if (event.data === (window as any).YT.PlayerState.ENDED) {
              handleNext();
            }
          }
        }
      });
    }
  }, [playerReady]);

  const checkConnection = async () => {
    try {
      const status = await api.getYouTubeStatus() as { connected: boolean; expires_at: string | null };
      setConnected(status.connected);
      if (status.connected) {
        loadPlaylists();
      }
    } catch (error) {
      console.error("Failed to check YouTube connection:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = async () => {
    try {
      const response = await api.initiateYouTubeLogin() as { auth_url: string };
      window.location.href = response.auth_url;
    } catch (error) {
      console.error("Failed to connect to YouTube:", error);
      toast.error("Failed to connect to YouTube");
    }
  };

  const handleDisconnect = async () => {
    try {
      await api.disconnectYouTube();
      setConnected(false);
      toast.success("Disconnected from YouTube");
    } catch (error) {
      console.error("Failed to disconnect:", error);
      toast.error("Failed to disconnect from YouTube");
    }
  };

  const loadPlaylists = async () => {
    try {
      const response = await api.getYouTubePlaylists() as { items: any[] };
      setPlaylists(response.items || []);
    } catch (error) {
      console.error("Failed to load playlists:", error);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;

    setLoadingSearch(true);
    try {
      const response = await api.searchYouTube(searchQuery) as { items: any[] };
      setSearchResults(response.items || []);
      setView("search");
    } catch (error) {
      console.error("Failed to search:", error);
      toast.error("Failed to search YouTube");
    } finally {
      setLoadingSearch(false);
    }
  };

  const playVideo = (videoId: string) => {
    if (playerRef.current && playerRef.current.loadVideoById) {
      playerRef.current.loadVideoById(videoId);
      setCurrentVideoId(videoId);
      setIsPlaying(true);
    }
  };

  const togglePlayPause = () => {
    if (!playerRef.current) return;

    if (isPlaying) {
      playerRef.current.pauseVideo();
    } else {
      playerRef.current.playVideo();
    }
  };

  const handleNext = () => {
    if (currentPlaylist.length === 0) return;
    
    const currentIndex = currentPlaylist.findIndex((v) => {
      const id = typeof v.id === "string" ? v.id : v.id.videoId;
      return id === currentVideoId;
    });
    
    if (currentIndex < currentPlaylist.length - 1) {
      const nextVideo = currentPlaylist[currentIndex + 1];
      const videoId = typeof nextVideo.id === "string" ? nextVideo.id : nextVideo.id.videoId;
      playVideo(videoId);
    }
  };

  const handlePrevious = () => {
    if (currentPlaylist.length === 0) return;
    
    const currentIndex = currentPlaylist.findIndex((v) => {
      const id = typeof v.id === "string" ? v.id : v.id.videoId;
      return id === currentVideoId;
    });
    
    if (currentIndex > 0) {
      const prevVideo = currentPlaylist[currentIndex - 1];
      const videoId = typeof prevVideo.id === "string" ? prevVideo.id : prevVideo.id.videoId;
      playVideo(videoId);
    }
  };

  const handleVolumeChange = (newVolume: number) => {
    setVolume(newVolume);
    if (playerRef.current && playerRef.current.setVolume) {
      playerRef.current.setVolume(newVolume);
    }
    if (newVolume > 0) {
      setIsMuted(false);
    }
  };

  const toggleMute = () => {
    if (!playerRef.current) return;

    if (isMuted) {
      playerRef.current.unMute();
      setIsMuted(false);
    } else {
      playerRef.current.mute();
      setIsMuted(true);
    }
  };

  const loadPlaylistVideos = async (playlistId: string) => {
    try {
      const response = await api.getYouTubePlaylistItems(playlistId) as { items: any[] };
      const videos = response.items || [];
      setCurrentPlaylist(videos);
      if (videos.length > 0) {
        const firstVideo = videos[0];
        const videoId = firstVideo.contentDetails?.videoId || firstVideo.snippet?.resourceId?.videoId;
        if (videoId) {
          playVideo(videoId);
        }
      }
      setView("home");
    } catch (error) {
      console.error("Failed to load playlist:", error);
      toast.error("Failed to load playlist");
    }
  };

  const loadLikedVideos = async () => {
    try {
      const response = await api.getYouTubeLikedVideos() as { items: any[] };
      setCurrentPlaylist(response.items || []);
      setView("liked");
    } catch (error) {
      console.error("Failed to load liked videos:", error);
      toast.error("Failed to load liked videos");
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gradient-to-b from-red-900/20 to-[#0c0e12]">
        <Loader2 className="w-8 h-8 animate-spin text-red-500" />
      </div>
    );
  }

  if (!connected) {
    return (
      <div className="flex-1 flex items-center justify-center bg-gradient-to-b from-red-900/20 to-[#0c0e12] p-8">
        <div className="text-center space-y-6 max-w-md">
          <div className="w-20 h-20 mx-auto bg-red-500/10 rounded-full flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-12 h-12 fill-red-500">
              <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
            </svg>
          </div>
          <div>
            <h2 className="text-2xl font-bold text-foreground mb-2">Connect to YouTube</h2>
            <p className="text-muted-foreground">
              Watch and control YouTube videos directly in ChillChat
            </p>
          </div>
          <Button
            onClick={handleConnect}
            size="lg"
            className="bg-red-500 hover:bg-red-600 text-white"
          >
            Connect YouTube
          </Button>
        </div>
      </div>
    );
  }

  const currentVideo = currentPlaylist.find((v) => {
    const id = typeof v.id === "string" ? v.id : v.id.videoId;
    return id === currentVideoId;
  });

  return (
    <div className="flex-1 flex flex-col bg-gradient-to-b from-red-900/20 to-[#0c0e12] overflow-hidden">
      {/* Header */}
      <div className="h-16 border-b border-border px-6 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-4">
          <svg viewBox="0 0 24 24" className="w-8 h-8 fill-red-500">
            <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
          </svg>
          <h1 className="font-semibold text-xl">YouTube</h1>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => router.push("/channels/@me")}
            className="text-muted-foreground hover:text-foreground"
          >
            <Home className="w-4 h-4 mr-2" />
            Back to Chat
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleDisconnect}
            className="text-muted-foreground hover:text-red-500"
          >
            <LogOut className="w-4 h-4 mr-2" />
            Disconnect
          </Button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar with Video Player at Bottom */}
        <div className="w-80 border-r border-border flex flex-col flex-shrink-0 overflow-hidden">
          {/* Navigation Buttons */}
          <div className="p-4 space-y-2 flex-shrink-0">
            <Button
              variant={view === "home" ? "default" : "ghost"}
              className="w-full justify-start"
              onClick={() => setView("home")}
            >
              <Home className="w-4 h-4 mr-2" />
              Home
            </Button>
            <Button
              variant={view === "search" ? "default" : "ghost"}
              className="w-full justify-start"
              onClick={() => setView("search")}
            >
              <Search className="w-4 h-4 mr-2" />
              Search
            </Button>
            <Button
              variant={view === "playlists" ? "default" : "ghost"}
              className="w-full justify-start"
              onClick={() => setView("playlists")}
            >
              <List className="w-4 h-4 mr-2" />
              Your Playlists
            </Button>
            <Button
              variant={view === "liked" ? "default" : "ghost"}
              className="w-full justify-start"
              onClick={loadLikedVideos}
            >
              <Heart className="w-4 h-4 mr-2" />
              Liked Videos
            </Button>
          </div>

          {/* Spacer */}
          <div className="flex-1"></div>

          {/* Video Player at Bottom */}
          <div className="border-t border-border flex-shrink-0">
            {/* Now Playing Info */}
            {currentVideo && (
              <div className="px-4 py-3 border-b border-border bg-card/50">
                <h3 className="font-semibold text-sm line-clamp-2 text-foreground">
                  {currentVideo.snippet.title}
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  {currentVideo.snippet.channelTitle}
                </p>
              </div>
            )}

            {/* Video Player */}
            <div className="bg-black aspect-video w-full">
              <div id="youtube-player" className="w-full h-full"></div>
            </div>

            {/* Controls */}
            <div className="px-4 py-3 bg-card/50 border-t border-border">
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={handlePrevious}
                    disabled={currentPlaylist.length === 0}
                  >
                    <SkipBack className="w-4 h-4" />
                  </Button>
                  <Button
                    size="icon"
                    onClick={togglePlayPause}
                    className="h-9 w-9 rounded-full bg-red-500 hover:bg-red-600"
                    disabled={!currentVideoId}
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4" />
                    ) : (
                      <Play className="w-4 h-4" />
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    onClick={handleNext}
                    disabled={currentPlaylist.length === 0}
                  >
                    <SkipForward className="w-4 h-4" />
                  </Button>
                </div>

                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="h-8 w-8"
                  onClick={toggleMute}
                >
                  {isMuted || volume === 0 ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4" />
                  )}
                </Button>
              </div>
              <input
                type="range"
                min="0"
                max="100"
                value={volume}
                onChange={(e) => handleVolumeChange(Number(e.target.value))}
                className="w-full h-1 bg-gray-700 rounded-lg appearance-none cursor-pointer"
                style={{
                  background: `linear-gradient(to right, #ef4444 0%, #ef4444 ${volume}%, #374151 ${volume}%, #374151 100%)`
                }}
              />
            </div>
          </div>
        </div>

        {/* Main Content Area - Full Size for Lists */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Content Area */}
          <div className="flex-1 overflow-y-auto p-6">
            {view === "search" && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  <Input
                    placeholder="Search for videos..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyPress={(e) => e.key === "Enter" && handleSearch()}
                    className="flex-1"
                  />
                  <Button onClick={handleSearch} disabled={loadingSearch}>
                    {loadingSearch ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Search className="w-4 h-4" />
                    )}
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {searchResults.map((video) => {
                    const videoId = typeof video.id === "string" ? video.id : video.id.videoId;
                    return (
                      <div
                        key={videoId}
                        className="bg-card rounded-lg overflow-hidden cursor-pointer hover:bg-card/80 transition-colors"
                        onClick={() => {
                          setCurrentPlaylist(searchResults);
                          playVideo(videoId);
                        }}
                      >
                        <img
                          src={video.snippet.thumbnails.medium.url}
                          alt={video.snippet.title}
                          className="w-full aspect-video object-cover"
                        />
                        <div className="p-3">
                          <h3 className="font-semibold text-sm line-clamp-2">
                            {video.snippet.title}
                          </h3>
                          <p className="text-xs text-muted-foreground mt-1">
                            {video.snippet.channelTitle}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {view === "playlists" && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {playlists.map((playlist) => (
                  <div
                    key={playlist.id}
                    className="bg-card rounded-lg overflow-hidden cursor-pointer hover:bg-card/80 transition-colors"
                    onClick={() => loadPlaylistVideos(playlist.id)}
                  >
                    <img
                      src={playlist.snippet.thumbnails.medium.url}
                      alt={playlist.snippet.title}
                      className="w-full aspect-video object-cover"
                    />
                    <div className="p-3">
                      <h3 className="font-semibold text-sm line-clamp-2">
                        {playlist.snippet.title}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-1">
                        {playlist.contentDetails.itemCount} videos
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {view === "home" && currentPlaylist.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-lg font-semibold mb-4">Queue</h2>
                {currentPlaylist.map((video, index) => {
                  const videoId = typeof video.id === "string" ? video.id : video.id.videoId;
                  const isCurrentVideo = videoId === currentVideoId;
                  return (
                    <div
                      key={`${videoId}-${index}`}
                      className={`flex gap-3 p-3 rounded-lg cursor-pointer transition-colors ${
                        isCurrentVideo ? "bg-red-500/20" : "bg-card hover:bg-card/80"
                      }`}
                      onClick={() => playVideo(videoId)}
                    >
                      <img
                        src={video.snippet.thumbnails.medium.url}
                        alt={video.snippet.title}
                        className="w-24 h-16 object-cover rounded"
                      />
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-sm line-clamp-1">
                          {video.snippet.title}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          {video.snippet.channelTitle}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {view === "liked" && currentPlaylist.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {currentPlaylist.map((video) => {
                  const videoId = typeof video.id === "string" ? video.id : video.id.videoId;
                  return (
                    <div
                      key={videoId}
                      className="bg-card rounded-lg overflow-hidden cursor-pointer hover:bg-card/80 transition-colors"
                      onClick={() => playVideo(videoId)}
                    >
                      <img
                        src={video.snippet.thumbnails.medium.url}
                        alt={video.snippet.title}
                        className="w-full aspect-video object-cover"
                      />
                      <div className="p-3">
                        <h3 className="font-semibold text-sm line-clamp-2">
                          {video.snippet.title}
                        </h3>
                        <p className="text-xs text-muted-foreground mt-1">
                          {video.snippet.channelTitle}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

