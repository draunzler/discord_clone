"use client";

import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { Music, Youtube } from "lucide-react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";

export function MusicServiceSelector() {
  const [isOpen, setIsOpen] = useState(false);
  const [buttonPosition, setButtonPosition] = useState({ top: 0, left: 0 });
  const [isMounted, setIsMounted] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const router = useRouter();

  // Ensure component is mounted (for portal)
  useEffect(() => {
    setIsMounted(true);
  }, []);

  // Calculate button position when opening
  const handleToggle = () => {
    if (!isOpen && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect();
      setButtonPosition({
        top: rect.top - 100,
        left: rect.right + 8 // 8px gap
      });
    }
    setIsOpen(!isOpen);
  };

  // Close popover when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        popoverRef.current && 
        !popoverRef.current.contains(event.target as Node) &&
        buttonRef.current &&
        !buttonRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const handleSpotify = () => {
    setIsOpen(false);
    router.push("/spotify");
  };

  const handleYouTubeMusic = () => {
    setIsOpen(false);
    router.push("/youtube");
  };

  const popoverContent = isOpen && isMounted ? createPortal(
    <div 
      ref={popoverRef}
      className="fixed z-[9999] animate-in fade-in slide-in-from-left-2 duration-200"
      style={{
        top: `${buttonPosition.top}px`,
        left: `${buttonPosition.left}px`
      }}
    >
      <div className="bg-[#161921] rounded-lg shadow-2xl border border-border overflow-hidden min-w-[200px]">
            {/* Header */}
            <div className="px-4 py-3 border-b border-border">
              <h3 className="text-sm font-semibold text-foreground">Music Services</h3>
              <p className="text-xs text-muted-foreground mt-0.5">Choose a service to connect</p>
            </div>

            {/* Options */}
            <div className="py-2">
              {/* Spotify Option */}
              <button
                onClick={handleSpotify}
                className="w-full px-4 py-3 flex items-center gap-3 hover:bg-[#1e2129] transition-colors group"
              >
                <div className="w-10 h-10 rounded-lg bg-[#1DB954] flex items-center justify-center flex-shrink-0">
                  <svg
                    viewBox="0 0 24 24"
                    className="w-6 h-6 fill-white"
                    xmlns="http://www.w3.org/2000/svg"
                  >
                    <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
                  </svg>
                </div>
                <div className="flex-1 text-left">
                  <div className="text-sm font-semibold text-foreground group-hover:text-[#1DB954] transition-colors">
                    Spotify
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Stream music & podcasts
                  </div>
                </div>
              </button>

              {/* YouTube Option */}
              <button
                onClick={handleYouTubeMusic}
                className="w-full px-4 py-3 flex items-center gap-3 hover:bg-[#1e2129] transition-colors group"
              >
                <div className="w-10 h-10 rounded-lg bg-red-600 flex items-center justify-center flex-shrink-0">
                  <Youtube className="w-6 h-6 text-white" />
                </div>
                <div className="flex-1 text-left">
                  <div className="text-sm font-semibold text-foreground group-hover:text-red-500 transition-colors">
                    YouTube
                  </div>
                  <div className="text-xs text-muted-foreground">
                    Watch & play videos
                  </div>
                </div>
              </button>
            </div>
          </div>
    </div>,
    document.body
  ) : null;

  return (
    <>
      {/* Music Icon Button */}
      <Button
        ref={buttonRef}
        variant="ghost"
        onClick={handleToggle}
        className="w-12 h-12 rounded-full bg-card hover:bg-green-500 hover:rounded-2xl transition-all duration-200 flex items-center justify-center group server-icon"
        title="Music Services"
      >
        <Music className="w-6 h-6 text-green-500 group-hover:text-white transition-colors" />
      </Button>

      {/* Popover (rendered via portal) */}
      {popoverContent}
    </>
  );
}

