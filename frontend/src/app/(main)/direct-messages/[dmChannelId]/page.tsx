"use client";

import { ChatArea } from "@/components/chat-area";
import { useParams } from "next/navigation";

export default function DirectMessagePage() {
  const params = useParams();
  const dmChannelId = params?.dmChannelId as string;

  return (
    <div className="flex h-full">
      <ChatArea dmChannelId={dmChannelId} />
    </div>
  );
}

