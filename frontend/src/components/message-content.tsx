"use client";

import { MarkdownMessage } from "./markdown-message";

interface MessageContentProps {
  content: string;
  currentUserId?: string;
  serverId?: string;
}

export function MessageContent({ content, currentUserId, serverId }: MessageContentProps) {
  return <MarkdownMessage content={content} currentUserId={currentUserId} serverId={serverId} theme="dark" />;
}

