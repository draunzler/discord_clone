"use client";

import { useState, useEffect, useRef } from "react";
import { Search, Smile, Image as ImageIcon, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { tenorService, TenorGif } from "@/services";
import { useApp } from "@/contexts/app-context";

interface EnhancedEmojiPickerProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (emoji: string) => void;
}

const UNICODE_EMOJIS = [
  '😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂',
  '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩',
  '😘', '😗', '😚', '😙', '😋', '😛', '😜', '🤪',
  '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨',
  '😐', '😑', '😶', '😏', '😒', '🙄', '😬', '🤥',
  '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕',
  '🤢', '🤮', '🤧', '🥵', '🥶', '😶‍🌫️', '🥴', '😵',
  '🤯', '🤠', '🥳', '😎', '🤓', '🧐', '😕', '😟',
  '🙁', '☹️', '😮', '😯', '😲', '😳', '🥺', '😦',
  '😧', '😨', '😰', '😥', '😢', '😭', '😱', '😖',
  '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡',
  '😠', '🤬', '😈', '👿', '💀', '☠️', '💩', '🤡',
  '👋', '🤚', '🖐️', '✋', '🖖', '👌', '🤌', '🤏',
  '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆',
  '🖕', '👇', '☝️', '👍', '👎', '✊', '👊', '🤛',
  '🤜', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '✍️',
  '💅', '🤳', '💪', '🦾', '🦿', '🦵', '🦶', '👂',
  '❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍',
  '💔', '❤️‍🔥', '💕', '💞', '💓', '💗', '💖', '💘',
  '🔥', '✨', '💫', '⭐', '🌟', '💥', '💯', '👀',
];

export function EnhancedEmojiPicker({ isOpen, onClose, onSelect }: EnhancedEmojiPickerProps) {
  const [activeTab, setActiveTab] = useState<'emoji' | 'gif'>('emoji');
  const [selectedServerId, setSelectedServerId] = useState<string | 'unicode'>('unicode');
  const [emojiSearch, setEmojiSearch] = useState("");
  const [gifSearch, setGifSearch] = useState("");
  const [gifs, setGifs] = useState<TenorGif[]>([]);
  const [gifSuggestions, setGifSuggestions] = useState<string[]>([]);
  const [loadingGifs, setLoadingGifs] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const gifSearchTimeout = useRef<NodeJS.Timeout | null>(null);
  const { servers } = useApp();

  const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen, onClose]);

  // Load trending GIFs when GIF tab opens
  useEffect(() => {
    if (activeTab === 'gif' && gifs.length === 0 && !gifSearch) {
      loadTrendingGifs();
    }
  }, [activeTab]);

  // Search GIFs with debounce
  useEffect(() => {
    if (gifSearchTimeout.current) {
      clearTimeout(gifSearchTimeout.current);
    }

    if (gifSearch.trim()) {
      // Load suggestions
      gifSearchTimeout.current = setTimeout(async () => {
        try {
          const suggestionsData = await tenorService.getSearchSuggestions(gifSearch, 10);
          setGifSuggestions(suggestionsData.results);
        } catch (error) {
          console.error("Failed to load suggestions:", error);
        }
      }, 300);

      // Search GIFs
      gifSearchTimeout.current = setTimeout(async () => {
        await searchGifs(gifSearch);
      }, 500);
    } else {
      setGifSuggestions([]);
      loadTrendingGifs();
    }

    return () => {
      if (gifSearchTimeout.current) {
        clearTimeout(gifSearchTimeout.current);
      }
    };
  }, [gifSearch]);

  const loadTrendingGifs = async () => {
    try {
      setLoadingGifs(true);
      const data = await tenorService.getTrendingGifs(20);
      setGifs(data.results);
    } catch (error) {
      console.error("Failed to load trending GIFs:", error);
    } finally {
      setLoadingGifs(false);
    }
  };

  const searchGifs = async (query: string) => {
    try {
      setLoadingGifs(true);
      const data = await tenorService.searchGifs(query, 20);
      setGifs(data.results);
    } catch (error) {
      console.error("Failed to search GIFs:", error);
    } finally {
      setLoadingGifs(false);
    }
  };

  const handleSuggestionClick = (suggestion: string) => {
    setGifSearch(suggestion);
  };

  // Get all custom emojis from a specific server
  const getServerEmojis = (serverId: string) => {
    const server = servers.find(s => s.id === serverId);
    return server?.custom_emojis || [];
  };

  // Get all custom emojis across all servers for search
  const getAllCustomEmojis = () => {
    return servers.flatMap(server => 
      (server.custom_emojis || []).map((emoji: any) => ({
        ...emoji,
        serverId: server.id,
        serverName: server.name
      }))
    );
  };

  // Filter emojis based on search
  const getFilteredEmojis = () => {
    if (selectedServerId === 'unicode') {
      if (!emojiSearch) return UNICODE_EMOJIS;
      return [];
    }

    const serverEmojis = getServerEmojis(selectedServerId);
    if (!emojiSearch) return serverEmojis;

    return serverEmojis.filter((emoji: any) =>
      emoji.name.toLowerCase().includes(emojiSearch.toLowerCase())
    );
  };

  // Search across all servers
  const getSearchResults = () => {
    if (!emojiSearch) return [];
    
    const allEmojis = getAllCustomEmojis();
    return allEmojis.filter(emoji =>
      emoji.name.toLowerCase().includes(emojiSearch.toLowerCase())
    );
  };

  const displayEmojis = emojiSearch ? getSearchResults() : getFilteredEmojis();

  if (!isOpen) return null;

  return (
    <div
      ref={pickerRef}
      className="absolute bottom-full right-0 mb-2 bg-[#0c0e12] border border-border rounded-lg shadow-2xl z-50"
      style={{ width: '450px', maxHeight: '500px' }}
    >
      {/* Main Tabs */}
      <div className="flex border-b border-border">
        <button
          onClick={() => setActiveTab('emoji')}
          className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition-colors ${
            activeTab === 'emoji'
              ? 'text-primary border-b-2 border-primary bg-[#161921]'
              : 'text-muted-foreground hover:text-foreground hover:bg-[#161921]'
          }`}
        >
          <Smile className="w-4 h-4" />
          Emoji
        </button>
        <button
          onClick={() => setActiveTab('gif')}
          className={`flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium transition-colors ${
            activeTab === 'gif'
              ? 'text-primary border-b-2 border-primary bg-[#161921]'
              : 'text-muted-foreground hover:text-foreground hover:bg-[#161921]'
          }`}
        >
          <ImageIcon className="w-4 h-4" />
          GIF
        </button>
        <Button
          variant="ghost"
          size="icon"
          onClick={onClose}
          className="ml-auto m-2 h-8 w-8"
        >
          <X className="w-4 h-4" />
        </Button>
      </div>

      {/* Content */}
      {activeTab === 'emoji' ? (
        <div className="flex" style={{ height: '400px' }}>
          {/* Server Tabs (Vertical) */}
          <div className="w-16 bg-[#161921] border-r border-border overflow-y-auto flex flex-col gap-2 p-2">
            {/* Unicode Emojis */}
            <button
              onClick={() => {
                setSelectedServerId('unicode');
                setEmojiSearch("");
              }}
              className={`w-12 h-12 rounded-lg flex items-center justify-center transition-colors ${
                selectedServerId === 'unicode'
                  ? 'bg-primary text-white'
                  : 'bg-[#0c0e12] hover:bg-[#1e1f22] text-muted-foreground'
              }`}
              title="Unicode Emojis"
            >
              <Smile className="w-6 h-6" />
            </button>

            {/* Server Emojis */}
            {servers.filter(s => s.custom_emojis && s.custom_emojis.length > 0).map((server) => (
              <button
                key={server.id}
                onClick={() => {
                  setSelectedServerId(server.id);
                  setEmojiSearch("");
                }}
                className={`w-12 h-12 rounded-lg overflow-hidden transition-all ${
                  selectedServerId === server.id
                    ? 'ring-2 ring-primary'
                    : 'hover:ring-2 hover:ring-muted-foreground'
                }`}
                title={server.name}
              >
                {server.image_url ? (
                  <img
                    src={`${API_URL}${server.image_url}`}
                    alt={server.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-[#0c0e12] flex items-center justify-center text-xs font-bold text-foreground">
                    {server.name.charAt(0).toUpperCase()}
                  </div>
                )}
              </button>
            ))}
          </div>

          {/* Emoji Grid */}
          <div className="flex-1 flex flex-col">
            {/* Search Bar */}
            <div className="p-3 border-b border-border">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  type="text"
                  placeholder="Search emojis..."
                  value={emojiSearch}
                  onChange={(e) => setEmojiSearch(e.target.value)}
                  className="pl-9 bg-[#161921] border-none"
                />
              </div>
            </div>

            {/* Emoji List */}
            <div className="flex-1 overflow-y-auto p-3">
              {displayEmojis.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                  <Smile className="w-12 h-12 opacity-50 mb-2" />
                  <p className="text-sm">No emojis found</p>
                </div>
              ) : selectedServerId === 'unicode' ? (
                <div className="grid grid-cols-8 gap-2">
                  {displayEmojis.map((emoji: any, index: number) => (
                    <button
                      key={index}
                      onClick={() => onSelect(emoji as string)}
                      className="w-10 h-10 flex items-center justify-center text-2xl hover:bg-[#161921] rounded transition-colors"
                    >
                      {emoji}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-6 gap-2">
                  {displayEmojis.map((emoji: any) => (
                    <button
                      key={emoji.id}
                      onClick={() => onSelect(`:${emoji.name}:`)}
                      className="group relative w-full aspect-square flex flex-col items-center justify-center hover:bg-[#161921] rounded transition-colors p-1"
                      title={emoji.name}
                    >
                      <img
                        src={`${API_URL}${emoji.url}`}
                        alt={emoji.name}
                        className="w-full h-full object-contain"
                      />
                      <span className="absolute bottom-0 left-0 right-0 text-[10px] text-center bg-black/80 text-white opacity-0 group-hover:opacity-100 transition-opacity truncate px-1">
                        :{emoji.name}:
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col" style={{ height: '400px' }}>
          {/* GIF Search */}
          <div className="p-3 border-b border-border">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search GIFs..."
                value={gifSearch}
                onChange={(e) => setGifSearch(e.target.value)}
                className="pl-9 bg-[#161921] border-none"
              />
            </div>

            {/* Search Suggestions */}
            {gifSuggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-2">
                {gifSuggestions.map((suggestion, index) => (
                  <button
                    key={index}
                    onClick={() => handleSuggestionClick(suggestion)}
                    className="px-3 py-1 bg-[#161921] hover:bg-[#1e1f22] rounded-full text-xs text-foreground transition-colors"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* GIF Grid */}
          <div className="flex-1 overflow-y-auto p-3">
            {loadingGifs ? (
              <div className="flex items-center justify-center h-full">
                <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
              </div>
            ) : gifs.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                <ImageIcon className="w-12 h-12 opacity-50 mb-2" />
                <p className="text-sm">No GIFs found</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {gifs.map((gif) => {
                  const gifUrl = gif.media_formats.tinygif?.url || gif.media_formats.gif?.url;
                  return (
                    <button
                      key={gif.id}
                      onClick={() => onSelect(gifUrl || '')}
                      className="relative aspect-square rounded overflow-hidden hover:ring-2 hover:ring-primary transition-all"
                      title={gif.title}
                    >
                      <img
                        src={gifUrl}
                        alt={gif.title}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Powered by Tenor */}
          <div className="p-2 border-t border-border text-center">
            <p className="text-xs text-muted-foreground">Powered by Tenor</p>
          </div>
        </div>
      )}
    </div>
  );
}




