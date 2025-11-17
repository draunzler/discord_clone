"use client";

import { Image, FileText, Wrench } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface SlashCommand {
  name: string;
  icon: React.ReactNode;
  description: string;
  disabled?: boolean;
}

interface SlashCommandMenuProps {
  isOpen: boolean;
  onSelect: (command: string) => void;
  onClose: () => void;
  position?: { top: number; left: number };
  selectedIndex: number;
  onSelectedIndexChange?: (index: number) => void;
}

const COMMANDS: SlashCommand[] = [
  {
    name: "/imagine",
    icon: <Image className="w-4 h-4" />,
    description: "Generate images with AI",
  },
  {
    name: "/generate",
    icon: <FileText className="w-4 h-4" />,
    description: "Generate text with AI",
  },
  {
    name: "/build",
    icon: <Wrench className="w-4 h-4" />,
    description: "Build servers with AI",
  },
];

// Filter out disabled commands for navigation
const ACTIVE_COMMANDS = COMMANDS.filter(cmd => !cmd.disabled);

export function SlashCommandMenu({
  isOpen,
  onSelect,
  onClose,
  position,
  selectedIndex,
  onSelectedIndexChange,
}: SlashCommandMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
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

  if (!isOpen) return null;

  return (
    <div
      ref={menuRef}
      className="absolute z-50 bg-[#1e1f22] border border-[#383a40] rounded-lg shadow-xl w-80 overflow-hidden"
      style={{
        bottom: position?.top || 60,
        left: position?.left || 350,
      }}
    >
      <div className="p-2">
        <div className="text-xs font-semibold text-gray-400 px-2 py-1 mb-1">
          AI COMMANDS
        </div>
        {COMMANDS.map((command, index) => {
          const activeIndex = ACTIVE_COMMANDS.findIndex(cmd => cmd.name === command.name);
          const isSelected = !command.disabled && activeIndex === selectedIndex;
          
          return (
            <button
              key={command.name}
              onClick={() => !command.disabled && onSelect(command.name)}
              disabled={command.disabled}
              onMouseEnter={() => !command.disabled && onSelectedIndexChange?.(activeIndex)}
              className={`w-full flex items-start gap-3 px-2 py-2.5 rounded transition-colors text-left ${
                isSelected 
                  ? "bg-[#5865f2] text-white" 
                  : command.disabled 
                  ? "opacity-50 cursor-not-allowed" 
                  : "cursor-pointer hover:bg-[#404249]"
              }`}
            >
              <div className={`flex-shrink-0 mt-0.5 ${isSelected ? "text-white" : "text-primary"}`}>
                {command.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className={`text-sm font-medium ${isSelected ? "text-white" : "text-white"}`}>
                  {command.name}
                </div>
                <div className={`text-xs mt-0.5 ${isSelected ? "text-gray-200" : "text-gray-400"}`}>
                  {command.description}
                </div>
              </div>
            </button>
          );
        })}
      </div>
      <div className="bg-[#111214] px-3 py-2 text-xs text-gray-400 border-t border-[#383a40]">
        Use <kbd className="px-1.5 py-0.5 bg-[#1e1f22] rounded text-xs">↑↓</kbd> to navigate, <kbd className="px-1.5 py-0.5 bg-[#1e1f22] rounded text-xs">Enter</kbd> to select, <kbd className="px-1.5 py-0.5 bg-[#1e1f22] rounded text-xs">ESC</kbd> to dismiss
      </div>
    </div>
  );
}

// Export the navigation and selection functions for parent component
export { ACTIVE_COMMANDS };

