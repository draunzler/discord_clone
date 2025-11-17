"use client";

import { useState, useEffect } from "react";
import { X, Sparkles, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { imagenService, GeneratedImage } from "@/services/imagen.service";
import { toast } from "sonner";

interface AIImageGalleryProps {
  isOpen: boolean;
  onClose: () => void;
  channelId?: string;
}

export function AIImageGallery({ isOpen, onClose, channelId }: AIImageGalleryProps) {
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadImages();
    }
  }, [isOpen, channelId]);

  const loadImages = async () => {
    try {
      setLoading(true);
      const data = channelId
        ? await imagenService.getChannelImages(channelId)
        : await imagenService.getUserHistory();
      setImages(data);
    } catch (error) {
      console.error("Failed to load images:", error);
      toast.error("Failed to load AI-generated images");
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = async (imageUrl: string, prompt: string) => {
    try {
      const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
      const fullUrl = imageUrl.startsWith('http') ? imageUrl : `${API_URL}${imageUrl}`;
      
      const response = await fetch(fullUrl);
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${prompt.slice(0, 30).replace(/[^a-z0-9]/gi, '_')}.png`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      toast.success("Image downloaded!");
    } catch (error) {
      console.error("Failed to download image:", error);
      toast.error("Failed to download image");
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4">
      <div className="bg-[#0c0e12] rounded-lg w-full max-w-6xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            <h2 className="text-xl font-semibold text-foreground">
              {channelId ? "Channel AI Images" : "My AI Images"}
            </h2>
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center h-64">
              <Sparkles className="w-8 h-8 text-primary animate-pulse" />
            </div>
          ) : images.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
              <Sparkles className="w-12 h-12 mb-4 opacity-50" />
              <p className="text-lg">No AI-generated images yet</p>
              <p className="text-sm mt-2">Use /imagine in chat to create images</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {images.map((image) => {
                const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
                const fullUrl = image.image_url.startsWith('http') 
                  ? image.image_url 
                  : `${API_URL}${image.image_url}`;

                return (
                  <div
                    key={image.id}
                    className="group relative rounded-lg overflow-hidden bg-[#161921] border border-border hover:border-primary transition-colors cursor-pointer"
                  >
                    <div
                      className="aspect-square"
                      onClick={() => setSelectedImage(fullUrl)}
                    >
                      <img
                        src={fullUrl}
                        alt={image.prompt}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    
                    {/* Overlay with prompt and actions */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/0 to-black/0 opacity-0 group-hover:opacity-100 transition-opacity">
                      <div className="absolute bottom-0 left-0 right-0 p-3">
                        <p className="text-white text-sm font-medium mb-2 line-clamp-2">
                          {image.prompt}
                        </p>
                        <div className="flex items-center justify-between">
                          <span className="text-xs text-gray-300">
                            {new Date(image.created_at).toLocaleDateString()}
                          </span>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDownload(image.image_url, image.prompt);
                            }}
                            className="h-8 w-8 text-white hover:text-primary"
                          >
                            <Download className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Image Modal */}
      {selectedImage && (
        <div
          className="fixed inset-0 bg-black/95 z-[60] flex items-center justify-center"
          onClick={() => setSelectedImage(null)}
        >
          <Button
            variant="ghost"
            onClick={() => setSelectedImage(null)}
            className="absolute top-4 right-4 p-2 hover:bg-white/10 text-white rounded-full"
          >
            <X className="w-6 h-6" />
          </Button>
          <img
            src={selectedImage}
            alt="Fullscreen view"
            className="max-w-[90vw] max-h-[90vh] object-contain"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}


