"use client";

import { ChatArea } from "@/components/chat-area";
import { MemberSidebar } from "@/components/member-sidebar";
import { useParams } from "next/navigation";

export default function ChannelPage() {
  const params = useParams();
  const serverId = params?.serverId as string;
  const channelId = params?.channelId as string;

  return (
    <div className="flex h-full">
      <ChatArea serverId={serverId} channelId={channelId} />
      <MemberSidebar serverId={serverId} />
    </div>
  );
}

