"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeRaw from "rehype-raw";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { vscDarkPlus, vs } from "react-syntax-highlighter/dist/esm/styles/prism";
import { useState, useEffect } from "react";
import { Copy, Check, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";

interface MarkdownMessageProps {
  content: string;
  currentUserId?: string;
  serverId?: string;
  theme?: "dark" | "light";
}

interface CustomEmoji {
  id: string;
  name: string;
  url: string;
}

export function MarkdownMessage({
  content,
  currentUserId,
  serverId,
  theme = "dark",
}: MarkdownMessageProps) {
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [customEmojis, setCustomEmojis] = useState<CustomEmoji[]>([]);

  useEffect(() => {
    // Load custom emojis for the server
    if (serverId) {
      const loadCustomEmojis = async () => {
        try {
          const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
          const response = await fetch(`${API_URL}/api/servers/${serverId}`, {
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`,
            },
          });
          if (response.ok) {
            const server = await response.json();
            setCustomEmojis(server.custom_emojis || []);
          }
        } catch (error) {
          console.error("Failed to load custom emojis:", error);
        }
      };
      loadCustomEmojis();
    }
  }, [serverId]);

  const handleCopyCode = async (code: string, id: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedCode(id);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  // Parse content for @mentions and GIF links (emojis handled separately)
  const parseContent = (text: string) => {
    // First, handle @mentions
    let processed = text.replace(/@(\w+)/g, '<span class="mention" data-username="$1">@$1</span>');
    
    // Handle GIF/image links (Tenor, Giphy, direct image links)
    const gifPattern = /(https?:\/\/[^\s]+\.(?:gif|png|jpg|jpeg|webp|mp4)(?:\?[^\s]*)?)/gi;
    processed = processed.replace(gifPattern, (match) => {
      // If it's already in markdown image syntax, skip it
      if (text.includes(`![`)) {
        return match;
      }
      return `\n\n![](${match})\n\n`;
    });
    
    return processed;
  };

  // Process custom emojis separately to render as React components
  const renderContentWithEmojis = (text: string) => {
    const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const parts: (string | JSX.Element)[] = [];
    let lastIndex = 0;
    
    // Find all custom emoji patterns
    const emojiPattern = /:(\w+):/g;
    let match;
    
    while ((match = emojiPattern.exec(text)) !== null) {
      // Add text before the emoji
      if (match.index > lastIndex) {
        parts.push(text.substring(lastIndex, match.index));
      }
      
      const emojiName = match[1];
      const emoji = customEmojis.find(e => e.name === emojiName);
      
      if (emoji) {
        // Add emoji as React component
        parts.push(
          <img
            key={`emoji-${match.index}`}
            src={`${API_URL}${emoji.url}`}
            alt={`:${emojiName}:`}
            title={`:${emojiName}:`}
            className="custom-emoji"
            style={{ display: 'inline-block', width: '1.5em', height: '1.5em', verticalAlign: 'middle', margin: '0 0.1em', objectFit: 'contain' }}
          />
        );
      } else {
        // Keep original :emoji_name: if not found
        parts.push(match[0]);
      }
      
      lastIndex = match.index + match[0].length;
    }
    
    // Add remaining text
    if (lastIndex < text.length) {
      parts.push(text.substring(lastIndex));
    }
    
    return parts.length > 0 ? parts : [text];
  };

  const processedContent = parseContent(content);
  const contentParts = renderContentWithEmojis(processedContent);

  return (
    <div className="markdown-content prose prose-invert max-w-none">
      {contentParts.length > 1 || typeof contentParts[0] !== 'string' ? (
        <div className="inline-flex flex-wrap items-center gap-0">
          {contentParts.map((part, index) => 
            typeof part === 'string' ? (
              <ReactMarkdown
                key={index}
                remarkPlugins={[remarkGfm]}
                rehypePlugins={[rehypeRaw]}
                components={{
                  p: ({ children }) => <span className="inline">{children}</span>,
                  code({ node, inline, className, children, ...props }: any) {
                    const match = /language-(\w+)/.exec(className || "");
                    const language = match ? match[1] : "text";
                    const code = String(children).replace(/\n$/, "");
                    const codeId = `${language}-${code.slice(0, 20)}`;

                    if (!inline && match) {
                      return (
                        <div className="relative group my-4 rounded-lg overflow-hidden border border-border bg-[#1e1e1e]">
                          <div className="flex items-center justify-between px-4 py-2 bg-[#2d2d2d] border-b border-border/50">
                            <div className="flex items-center gap-2">
                              <Terminal className="w-4 h-4 text-muted-foreground" />
                              <span className="text-xs font-mono text-muted-foreground uppercase">
                                {language}
                              </span>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-xs"
                              onClick={() => handleCopyCode(code, codeId)}
                            >
                              {copiedCode === codeId ? (
                                <>
                                  <Check className="w-3 h-3 mr-1" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3 mr-1" />
                                  Copy
                                </>
                              )}
                            </Button>
                          </div>
                          <div className="overflow-x-auto">
                            <SyntaxHighlighter
                              style={theme === "dark" ? vscDarkPlus : vs}
                              language={language}
                              PreTag="div"
                              showLineNumbers={true}
                              wrapLines={true}
                              lineNumberStyle={{
                                minWidth: "3em",
                                paddingRight: "1em",
                                textAlign: "right",
                                userSelect: "none",
                                color: "#858585",
                              }}
                              customStyle={{
                                margin: 0,
                                padding: "1rem",
                                background: "#1e1e1e",
                                fontSize: "0.875rem",
                                lineHeight: "1.5",
                              }}
                              {...props}
                            >
                              {code}
                            </SyntaxHighlighter>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <code
                        className="px-1.5 py-0.5 rounded bg-[#2d2d2d] text-[#d4d4d4] font-mono text-[0.875em] border border-border/50"
                        {...props}
                      >
                        {children}
                      </code>
                    );
                  },
                  a({ href, children }: any) {
                    return (
                      <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary hover:underline"
                      >
                        {children}
                      </a>
                    );
                  },
                  span({ className, children, ...props }: any) {
                    if (className === "mention") {
                      return (
                        <span
                          className="bg-primary/20 text-primary px-1 rounded hover:bg-primary/30 transition-colors cursor-pointer font-semibold"
                          {...props}
                        >
                          {children}
                        </span>
                      );
                    }
                    return <span className={className} {...props}>{children}</span>;
                  },
                }}
              >
                {part}
              </ReactMarkdown>
            ) : part
          )}
        </div>
      ) : (
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          rehypePlugins={[rehypeRaw]}
          components={{
          // Code blocks with IDE features
          code({ node, inline, className, children, ...props }: any) {
            const match = /language-(\w+)/.exec(className || "");
            const language = match ? match[1] : "text";
            const code = String(children).replace(/\n$/, "");
            const codeId = `${language}-${code.slice(0, 20)}`;

            if (!inline && match) {
              return (
                <div className="relative group my-4 rounded-lg overflow-hidden border border-border bg-[#1e1e1e]">
                  {/* Code block header with language and copy button */}
                  <div className="flex items-center justify-between px-4 py-2 bg-[#2d2d2d] border-b border-border/50">
                    <div className="flex items-center gap-2">
                      <Terminal className="w-4 h-4 text-muted-foreground" />
                      <span className="text-xs font-mono text-muted-foreground uppercase">
                        {language}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-xs"
                      onClick={() => handleCopyCode(code, codeId)}
                    >
                      {copiedCode === codeId ? (
                        <>
                          <Check className="w-3 h-3 mr-1" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3 mr-1" />
                          Copy
                        </>
                      )}
                    </Button>
                  </div>

                  {/* Code content with syntax highlighting */}
                  <div className="overflow-x-auto">
                    <SyntaxHighlighter
                      style={theme === "dark" ? vscDarkPlus : vs}
                      language={language}
                      PreTag="div"
                      showLineNumbers={true}
                      wrapLines={true}
                      lineNumberStyle={{
                        minWidth: "3em",
                        paddingRight: "1em",
                        textAlign: "right",
                        userSelect: "none",
                        color: "#858585",
                      }}
                      customStyle={{
                        margin: 0,
                        padding: "1rem",
                        background: "#1e1e1e",
                        fontSize: "0.875rem",
                        lineHeight: "1.5",
                      }}
                      {...props}
                    >
                      {code}
                    </SyntaxHighlighter>
                  </div>
                </div>
              );
            }

            // Inline code
            return (
              <code
                className="px-1.5 py-0.5 rounded bg-[#2d2d2d] text-[#d4d4d4] font-mono text-[0.875em] border border-border/50"
                {...props}
              >
                {children}
              </code>
            );
          },

          // Links
          a({ href, children }: any) {
            return (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                {children}
              </a>
            );
          },

          // Mentions (custom handling)
          span({ className, children, ...props }: any) {
            if (className === "mention") {
              return (
                <span
                  className="bg-primary/20 text-primary px-1 rounded hover:bg-primary/30 transition-colors cursor-pointer font-semibold"
                  {...props}
                >
                  {children}
                </span>
              );
            }
            return <span className={className} {...props}>{children}</span>;
          },

          // Headings
          h1: ({ children }) => (
            <h1 className="text-2xl font-bold mt-4 mb-2 text-foreground border-b border-border pb-2">
              {children}
            </h1>
          ),
          h2: ({ children }) => (
            <h2 className="text-xl font-bold mt-3 mb-2 text-foreground">
              {children}
            </h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-lg font-bold mt-2 mb-1 text-foreground">
              {children}
            </h3>
          ),

          // Lists
          ul: ({ children }) => (
            <ul className="list-disc list-inside my-2 space-y-1 text-foreground">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal list-inside my-2 space-y-1 text-foreground">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="text-foreground">{children}</li>,

          // Blockquotes
          blockquote: ({ children }) => (
            <blockquote className="border-l-4 border-primary/50 pl-4 my-2 italic text-muted-foreground">
              {children}
            </blockquote>
          ),

          // Tables
          table: ({ children }) => (
            <div className="overflow-x-auto my-4">
              <table className="min-w-full border border-border rounded-lg">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-card border-b border-border">{children}</thead>
          ),
          tbody: ({ children }) => <tbody>{children}</tbody>,
          tr: ({ children }) => (
            <tr className="border-b border-border last:border-0">{children}</tr>
          ),
          th: ({ children }) => (
            <th className="px-4 py-2 text-left font-semibold text-foreground">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-4 py-2 text-foreground">{children}</td>
          ),

          // Paragraphs
          p: ({ children }) => (
            <p className="text-foreground my-2 break-words leading-relaxed">
              {children}
            </p>
          ),

          // Horizontal rule
          hr: () => <hr className="my-4 border-border" />,

          // Images
          img: ({ src, alt }) => (
            <img
              src={src}
              alt={alt}
              className="max-w-full h-auto rounded-lg my-2"
              loading="lazy"
            />
          ),

          // Strong/Bold
          strong: ({ children }) => (
            <strong className="font-bold text-foreground">{children}</strong>
          ),

          // Emphasis/Italic
          em: ({ children }) => (
            <em className="italic text-foreground">{children}</em>
          ),

          // Strikethrough
          del: ({ children }) => (
            <del className="line-through text-muted-foreground">{children}</del>
          ),
        }}
        >
          {processedContent}
        </ReactMarkdown>
      )}

      <style jsx global>{`
        .markdown-content {
          word-wrap: break-word;
          overflow-wrap: break-word;
        }

        .markdown-content pre {
          margin: 0;
        }

        .markdown-content :first-child {
          margin-top: 0;
        }

        .markdown-content :last-child {
          margin-bottom: 0;
        }

        /* Custom emoji styling */
        .markdown-content .custom-emoji {
          display: inline-block;
          width: 1.5em;
          height: 1.5em;
          vertical-align: middle;
          margin: 0 0.1em;
          object-fit: contain;
        }

        /* Custom scrollbar for code blocks */
        .markdown-content pre::-webkit-scrollbar {
          height: 8px;
        }

        .markdown-content pre::-webkit-scrollbar-track {
          background: #2d2d2d;
        }

        .markdown-content pre::-webkit-scrollbar-thumb {
          background: #555;
          border-radius: 4px;
        }

        .markdown-content pre::-webkit-scrollbar-thumb:hover {
          background: #666;
        }
      `}</style>
    </div>
  );
}


