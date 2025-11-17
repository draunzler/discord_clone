"use client";
import { Button } from "@/components/ui/button";
import { Users, UserPlus, Inbox, Search } from "lucide-react";

export default function DirectMessagesPage() {
  return (
    <div className="flex-1 flex flex-col bg-[#1e1f28]">
      {/* Header */}
      <div className="h-12 px-4 flex items-center border-b border-border shadow-md">
        <div className="flex items-center">
          <Users className="w-6 h-6 text-muted-foreground mr-2" />
          <h1 className="font-semibold text-foreground">Friends</h1>
        </div>
        <div className="ml-auto flex items-center space-x-4">
          <Button variant="ghost" className="px-2 py-1 h-auto text-sm text-muted-foreground hover:text-foreground transition-colors">
            Online
          </Button>
          <Button variant="ghost" className="px-2 py-1 h-auto text-sm text-muted-foreground hover:text-foreground transition-colors">
            All
          </Button>
          <Button variant="ghost" className="px-2 py-1 h-auto text-sm text-muted-foreground hover:text-foreground transition-colors">
            Pending
          </Button>
          <Button variant="ghost" className="px-2 py-1 h-auto text-sm text-muted-foreground hover:text-foreground transition-colors">
            Blocked
          </Button>
          <Button className="px-3 py-1.5 h-auto bg-green-600 hover:bg-green-700 text-white text-sm rounded transition-colors flex items-center">
            <UserPlus className="w-4 h-4 mr-1" />
            Add Friend
          </Button>
        </div>
      </div>

      {/* Search bar */}
      <div className="px-4 py-4">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search"
            className="w-full pl-10 pr-4 py-2 bg-[#0c0e12] text-foreground border-none rounded text-sm focus:outline-none"
          />
        </div>
      </div>

      {/* Main content area */}
      <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground px-4">
        <div className="flex flex-col items-center max-w-md">
          <Inbox className="w-32 h-32 mb-6 text-muted-foreground opacity-50" />
          <h2 className="text-xl font-semibold mb-3 text-foreground">
            No one's around to play with Wumpus.
          </h2>
          <p className="text-center text-sm leading-relaxed">
            When you start a conversation with someone, their messages will appear here. 
            You can add friends by clicking the "Add Friend" button above!
          </p>
        </div>
      </div>
    </div>
  );
}

