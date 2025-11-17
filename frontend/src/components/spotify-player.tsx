"use client";

import { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import {
  Play,
  Pause,
  SkipForward,
  SkipBack,
  Volume2,
  VolumeX,
  Heart,
  Search,
  Music,
  Clock,
  User,
  LogOut,
  Settings
} from "lucide-react";
import { spotifyService } from "@/services";
import { toast } from "sonner";

interface Track {
  id: string;
  name: string;
  artists: { name: string }[];
  album: {
    name: string;
    images: { url: string }[];
  };
  duration_ms: number;
  uri: string;
}

interface PlaybackState {
  is_playing: boolean;
  progress_ms: number;
  item: Track | null;
  device: {
    volume_percent: number;
  };
}

export function SpotifyPlayer() {
  const [connected, setConnected] = useState(false);
  const [playbackState, setPlaybackState] = useState<PlaybackState | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [playlists, setPlaylists] = useState<any[]>([]);
  const [volume, setVolume] = useState(50);
  const [muted, setMuted] = useState(false);
  const [showDisconnectConfirm, setShowDisconnectConfirm] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    checkConnection();
    loadPlaylists();

    return () => {
      // Cleanup WebSocket on unmount
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  const connectWebSocket = () => {
    // Get token from localStorage
    const token = localStorage.getItem("token");
    if (!token) {
      console.error("No auth token found");
      return;
    }

    const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const wsUrl = API_URL.replace(/^http/, "ws") + `/api/spotify/ws?token=${token}`;

    const ws = new WebSocket(wsUrl);

    ws.onopen = () => {
      console.log("✅ Spotify WebSocket connected");
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);

        switch (data.type) {
          case "initial_state":
            console.log("📦 Received initial playback state");
            setPlaybackState(data.state);
            if (data.state.device?.volume_percent) {
              setVolume(data.state.device.volume_percent);
            }
            break;

          case "playback_update":
            console.log("🔄 Playback state updated");
            setPlaybackState(data.state);
            break;

          case "error":
            console.error("❌ Spotify WebSocket error:", data.message);
            toast.error(data.message);
            break;

          case "pong":
            // Heartbeat response
            break;

          default:
            console.log("Unknown message type:", data.type);
        }
      } catch (error) {
        console.error("Failed to parse WebSocket message:", error);
      }
    };

    ws.onerror = (error) => {
      console.error("WebSocket error:", error);
      toast.error("Failed to connect to Spotify updates");
    };

    ws.onclose = () => {
      console.log("❌ Spotify WebSocket disconnected");
      // Attempt to reconnect after 3 seconds
      setTimeout(() => {
        if (connected) {
          console.log("🔄 Reconnecting to Spotify WebSocket...");
          connectWebSocket();
        }
      }, 3000);
    };

    wsRef.current = ws;

    // Send periodic pings to keep connection alive
    const pingInterval = setInterval(() => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: "ping" }));
      }
    }, 30000); // Every 30 seconds

    // Clear ping interval on close
    ws.addEventListener("close", () => {
      clearInterval(pingInterval);
    });
  };

  const checkConnection = async () => {
    try {
      const status = await spotifyService.getStatus();
      setConnected(status.connected);
      if (status.connected) {
        connectWebSocket();
      }
    } catch (error) {
      console.error("Failed to check Spotify connection:", error);
    }
  };

  const handleDisconnect = async () => {
    try {
      // Disconnect WebSocket first
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }

      // Call disconnect API
      await spotifyService.disconnect();
      
      // Reset state
      setConnected(false);
      setPlaybackState(null);
      setPlaylists([]);
      setSearchResults([]);
      
      toast.success("Spotify disconnected successfully");
    } catch (error) {
      console.error("Failed to disconnect Spotify:", error);
      toast.error("Failed to disconnect Spotify");
    }
  };

  const handleLogin = async () => {
    try {
      const { auth_url } = await spotifyService.getLoginUrl();
      // Open Spotify OAuth in a popup
      const width = 500;
      const height = 700;
      const left = window.innerWidth / 2 - width / 2;
      const top = window.innerHeight / 2 - height / 2;
      
      window.open(
        auth_url,
        "Spotify Login",
        `width=${width},height=${height},left=${left},top=${top}`
      );

      // Listen for OAuth completion
      const checkInterval = setInterval(async () => {
        const status = await spotifyService.getStatus();
        if (status.connected) {
          setConnected(true);
          clearInterval(checkInterval);
          toast.success("Spotify connected successfully!");
          connectWebSocket();
          loadPlaylists();
        }
      }, 1000);

      // Stop checking after 60 seconds
      setTimeout(() => clearInterval(checkInterval), 60000);
    } catch (error) {
      console.error("Failed to initiate Spotify login:", error);
      toast.error("Failed to connect to Spotify");
    }
  };


  const loadPlaylists = async () => {
    try {
      const response = await spotifyService.getPlaylists(20) as { items: any[] };
      setPlaylists(response.items || []);
    } catch (error) {
      console.error("Failed to load playlists:", error);
    }
  };

  const handlePlayPause = async () => {
    try {
      if (playbackState?.is_playing) {
        await spotifyService.pause();
      } else {
        await spotifyService.play();
      }
      // WebSocket will update state automatically
    } catch (error) {
      toast.error("Failed to control playback");
    }
  };

  const handleNext = async () => {
    try {
      await spotifyService.next();
      // WebSocket will update state automatically
    } catch (error) {
      toast.error("Failed to skip track");
    }
  };

  const handlePrevious = async () => {
    try {
      await spotifyService.previous();
      // WebSocket will update state automatically
    } catch (error) {
      toast.error("Failed to go to previous track");
    }
  };

  const handleVolumeChange = async (value: number[]) => {
    const newVolume = value[0];
    setVolume(newVolume);
    try {
      await spotifyService.setVolume(newVolume);
    } catch (error) {
      console.error("Failed to set volume:", error);
    }
  };

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    try {
      const response = await spotifyService.search(searchQuery, "track") as { tracks?: { items: any[] } };
      setSearchResults(response.tracks?.items || []);
    } catch (error) {
      toast.error("Failed to search");
    }
  };

  const handlePlayTrack = async (trackUri: string) => {
    try {
      await spotifyService.play(undefined, undefined, [trackUri]);
      toast.success("Playing track");
      // WebSocket will update state automatically
    } catch (error) {
      toast.error("Failed to play track. Make sure Spotify is open on a device.");
    }
  };

  const handlePlayPlaylist = async (contextUri: string) => {
    try {
      await spotifyService.play(undefined, contextUri);
      toast.success("Playing playlist");
      // WebSocket will update state automatically
    } catch (error) {
      toast.error("Failed to play playlist. Make sure Spotify is open on a device.");
    }
  };

  const formatDuration = (ms: number) => {
    const minutes = Math.floor(ms / 60000);
    const seconds = Math.floor((ms % 60000) / 1000);
    return `${minutes}:${seconds.toString().padStart(2, "0")}`;
  };

  if (!connected) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-gradient-to-br from-[#1DB954] via-[#191414] to-[#0c0e12] p-8">
        <div className="text-center space-y-6 max-w-md">
          <div className="w-32 h-32 mx-auto bg-[#1DB954] rounded-full flex items-center justify-center">
            <Music className="w-16 h-16 text-white" />
          </div>
          <div>
            <h2 className="text-3xl font-bold text-white mb-2">Connect Spotify</h2>
            <p className="text-gray-300">
              Connect your Spotify account to control playback, browse playlists, and more right from ChillChat
            </p>
          </div>
          <Button
            onClick={handleLogin}
            size="lg"
            className="bg-[#1DB954] hover:bg-[#1ed760] text-white font-semibold px-8"
          >
            Connect with Spotify
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-gradient-to-br from-[#191414] via-[#0c0e12] to-[#0c0e12]">
      {/* Header with Search Bar and Account */}
      <div className="p-6 border-b border-border/50">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h2 className="text-2xl font-bold text-white flex items-center gap-2">
            <Music className="w-6 h-6 text-[#1DB954]" />
            Spotify Player
          </h2>
          
          {/* Spotify Account Actions */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowDisconnectConfirm(true)}
              className="border-[#1DB954]/30 text-white hover:bg-[#1DB954]/10 hover:text-[#1DB954]"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Disconnect Spotify
            </Button>
          </div>
        </div>
        
        {/* Search Bar */}
        <form onSubmit={handleSearch} className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder="Search for songs, artists, or albums..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 bg-[#282828] border-none text-white placeholder:text-gray-400"
            />
          </div>
          <Button type="submit" className="bg-[#1DB954] hover:bg-[#1ed760]">
            Search
          </Button>
        </form>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-6 max-h-[calc(100vh-135px)]">
        {searchResults.length > 0 ? (
          <div>
            <h3 className="text-xl font-bold text-white mb-4">Search Results</h3>
            <div className="space-y-2">
              {searchResults.map((track) => (
                <div
                  key={track.id}
                  onClick={() => handlePlayTrack(track.uri)}
                  className="flex items-center gap-4 p-3 rounded-lg bg-[#282828] hover:bg-[#3e3e3e] cursor-pointer transition-colors group"
                >
                  <img
                    src={track.album.images[2]?.url || track.album.images[0]?.url}
                    alt={track.name}
                    className="w-12 h-12 rounded"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold text-white truncate">{track.name}</div>
                    <div className="text-sm text-gray-400 truncate">
                      {track.artists.map((a) => a.name).join(", ")}
                    </div>
                  </div>
                  <div className="text-sm text-gray-400">{formatDuration(track.duration_ms)}</div>
                  <Play className="w-5 h-5 text-[#1DB954] opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div>
            <h3 className="text-xl font-bold text-white mb-4">Your Playlists</h3>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {playlists.map((playlist) => (
                <div
                  key={playlist.id}
                  onClick={() => handlePlayPlaylist(playlist.uri)}
                  className="bg-[#181818] rounded-lg p-4 hover:bg-[#282828] cursor-pointer transition-colors group"
                >
                  <div className="aspect-square mb-4 relative">
                    <img
                      src={playlist.images[0]?.url || "/placeholder-playlist.png"}
                      alt={playlist.name}
                      className="w-full h-full object-cover rounded"
                    />
                    <div className="absolute bottom-2 right-2 w-12 h-12 rounded-full bg-[#1DB954] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all transform translate-y-2 group-hover:translate-y-0 shadow-lg">
                      <Play className="w-6 h-6 text-black ml-1" />
                    </div>
                  </div>
                  <h4 className="font-bold text-white truncate">{playlist.name}</h4>
                  <p className="text-sm text-gray-400 truncate">
                    {playlist.tracks?.total || 0} tracks
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Now Playing Bar */}
      {playbackState?.item && (
        <div className="h-24 border-t border-border/50 bg-[#181818] px-6 flex items-center justify-between gap-6">
          {/* Track Info */}
          <div className="flex items-center gap-4 flex-1 min-w-0">
            <img
              src={playbackState.item.album.images[2]?.url || playbackState.item.album.images[0]?.url}
              alt={playbackState.item.name}
              className="w-16 h-16 rounded"
            />
            <div className="min-w-0 flex-1">
              <div className="font-semibold text-white truncate">{playbackState.item.name}</div>
              <div className="text-sm text-gray-400 truncate">
                {playbackState.item.artists.map((a) => a.name).join(", ")}
              </div>
            </div>
          </div>

          {/* Player Controls */}
          <div className="flex flex-col items-center gap-2 flex-1">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                onClick={handlePrevious}
                className="text-gray-400 hover:text-white"
              >
                <SkipBack className="w-5 h-5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={handlePlayPause}
                className="w-10 h-10 rounded-full bg-white hover:bg-gray-200 text-black"
              >
                {playbackState.is_playing ? (
                  <Pause className="w-5 h-5" />
                ) : (
                  <Play className="w-5 h-5 ml-0.5" />
                )}
              </Button>
              <Button
                variant="ghost"
                size="icon"
                onClick={handleNext}
                className="text-gray-400 hover:text-white"
              >
                <SkipForward className="w-5 h-5" />
              </Button>
            </div>
            <div className="flex items-center gap-2 w-full max-w-md">
              <span className="text-xs text-gray-400">
                {formatDuration(playbackState.progress_ms)}
              </span>
              <div className="flex-1 h-1 bg-gray-700 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white rounded-full transition-all"
                  style={{
                    width: `${(playbackState.progress_ms / playbackState.item.duration_ms) * 100}%`,
                  }}
                />
              </div>
              <span className="text-xs text-gray-400">
                {formatDuration(playbackState.item.duration_ms)}
              </span>
            </div>
          </div>

          {/* Volume Control */}
          <div className="flex items-center gap-2 flex-1 justify-end">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMuted(!muted)}
              className="text-gray-400 hover:text-white"
            >
              {muted || volume === 0 ? (
                <VolumeX className="w-5 h-5" />
              ) : (
                <Volume2 className="w-5 h-5" />
              )}
            </Button>
            <Slider
              value={[volume]}
              onValueChange={handleVolumeChange}
              max={100}
              step={1}
              className="w-24"
            />
          </div>
        </div>
      )}

      {/* Disconnect Confirmation Modal */}
      {showDisconnectConfirm && (
        <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50">
          <div className="bg-[#161921] rounded-lg p-6 max-w-md w-full mx-4 shadow-2xl border border-border">
            <h3 className="text-xl font-bold text-white mb-3">Disconnect Spotify</h3>
            <p className="text-gray-300 mb-6">
              Are you sure you want to disconnect your Spotify account? You'll need to reconnect to control playback and access your playlists.
            </p>
            <div className="flex justify-end gap-3">
              <Button
                variant="ghost"
                onClick={() => setShowDisconnectConfirm(false)}
                className="text-white hover:bg-[#282828]"
              >
                Cancel
              </Button>
              <Button
                onClick={() => {
                  setShowDisconnectConfirm(false);
                  handleDisconnect();
                }}
                className="bg-[#1DB954] hover:bg-[#1ed760] text-white"
              >
                Disconnect
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

