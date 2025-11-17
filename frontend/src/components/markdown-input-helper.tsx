"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Bold,
  Italic,
  Strikethrough,
  Code,
  Link,
  List,
  ListOrdered,
  Quote,
  Heading1,
  Heading2,
  Eye,
  EyeOff,
  HelpCircle,
  Terminal,
} from "lucide-react";
import { MarkdownMessage } from "./markdown-message";
import { CodeEditorDialog } from "./code-editor-dialog";

interface MarkdownInputHelperProps {
  value: string;
  onChange: (value: string) => void;
  showPreview?: boolean;
  onTogglePreview?: (show: boolean) => void;
}

export function MarkdownInputHelper({
  value,
  onChange,
  showPreview = false,
  onTogglePreview,
}: MarkdownInputHelperProps) {
  const [showHelp, setShowHelp] = useState(false);
  const [showCodeEditor, setShowCodeEditor] = useState(false);

  const insertMarkdown = (before: string, after: string = "", placeholder: string = "") => {
    const textarea = document.querySelector('input[name="message"]') as HTMLInputElement;
    if (!textarea) return;

    const start = textarea.selectionStart || 0;
    const end = textarea.selectionEnd || 0;
    const selectedText = value.substring(start, end) || placeholder;
    const newText = value.substring(0, start) + before + selectedText + after + value.substring(end);

    onChange(newText);

    // Set cursor position after insertion
    setTimeout(() => {
      const newPosition = start + before.length + selectedText.length;
      textarea.setSelectionRange(newPosition, newPosition);
      textarea.focus();
    }, 0);
  };

  const formatButtons = [
    { icon: Bold, label: "Bold", action: () => insertMarkdown("**", "**", "bold text") },
    { icon: Italic, label: "Italic", action: () => insertMarkdown("*", "*", "italic text") },
    { icon: Strikethrough, label: "Strikethrough", action: () => insertMarkdown("~~", "~~", "strikethrough") },
    { icon: Code, label: "Inline Code", action: () => insertMarkdown("`", "`", "code") },
    { icon: Heading1, label: "Heading 1", action: () => insertMarkdown("# ", "", "Heading") },
    { icon: Heading2, label: "Heading 2", action: () => insertMarkdown("## ", "", "Heading") },
    { icon: Link, label: "Link", action: () => insertMarkdown("[", "](url)", "link text") },
    { icon: List, label: "Bullet List", action: () => insertMarkdown("- ", "", "list item") },
    { icon: ListOrdered, label: "Numbered List", action: () => insertMarkdown("1. ", "", "list item") },
    { icon: Quote, label: "Quote", action: () => insertMarkdown("> ", "", "quote") },
  ];

  const codeBlockButton = {
    icon: Code,
    label: "Code Block",
    action: () => insertMarkdown("```javascript\n", "\n```", "// your code here"),
  };

  const handleCodeInsert = (code: string, language: string) => {
    const formattedCode = `\`\`\`${language}\n${code}\n\`\`\``;
    const currentValue = value;
    const newValue = currentValue ? `${currentValue}\n\n${formattedCode}` : formattedCode;
    onChange(newValue);
  };

  return (
    <div className="space-y-2">
      {/* Formatting Toolbar */}
      <div className="flex items-center gap-1 px-2 py-1 bg-card/50 rounded-t-lg border border-b-0 border-border">
        <div className="flex items-center gap-1 flex-wrap">
          {formatButtons.map((button) => (
            <Button
              key={button.label}
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={button.action}
              title={button.label}
              type="button"
            >
              <button.icon className="w-4 h-4" />
            </Button>
          ))}
          <div className="w-px h-4 bg-border mx-1" />
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={codeBlockButton.action}
            title={codeBlockButton.label}
            type="button"
          >
            <codeBlockButton.icon className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 bg-primary/10 hover:bg-primary/20"
            onClick={() => setShowCodeEditor(true)}
            title="Full IDE Editor"
            type="button"
          >
            <Terminal className="w-4 h-4 text-primary" />
          </Button>
        </div>

        <div className="flex-1" />

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={() => setShowHelp(!showHelp)}
            title="Markdown Help"
            type="button"
          >
            <HelpCircle className="w-4 h-4" />
          </Button>
          {onTogglePreview && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => onTogglePreview(!showPreview)}
              title={showPreview ? "Hide Preview" : "Show Preview"}
              type="button"
            >
              {showPreview ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </Button>
          )}
        </div>
      </div>

      {/* Markdown Help Panel */}
      {showHelp && (
        <div className="p-4 bg-card border border-border rounded-lg space-y-3 text-sm">
          <h3 className="font-semibold text-foreground flex items-center gap-2">
            <HelpCircle className="w-4 h-4" />
            Markdown Formatting Guide
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-2">
              <div>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded">**bold**</code>
                <span className="text-muted-foreground ml-2">→ <strong>bold</strong></span>
              </div>
              <div>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded">*italic*</code>
                <span className="text-muted-foreground ml-2">→ <em>italic</em></span>
              </div>
              <div>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded">~~strike~~</code>
                <span className="text-muted-foreground ml-2">→ <del>strike</del></span>
              </div>
              <div>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded">`code`</code>
                <span className="text-muted-foreground ml-2">→ inline code</span>
              </div>
            </div>
            <div className="space-y-2">
              <div>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded"># Heading 1</code>
              </div>
              <div>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded">## Heading 2</code>
              </div>
              <div>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded">- List item</code>
              </div>
              <div>
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded">&gt; Quote</code>
              </div>
            </div>
          </div>
          <div className="pt-2 border-t border-border">
            <div className="font-semibold text-foreground mb-2">Code Blocks:</div>
            <code className="text-xs bg-muted px-2 py-1 rounded block">
              ```javascript<br />
              const hello = "world";<br />
              ```
            </code>
            <div className="text-xs text-muted-foreground mt-2">
              Supported languages: javascript, typescript, python, java, go, rust, html, css, sql, bash, and more!
            </div>
          </div>
        </div>
      )}

      {/* Preview Panel */}
      {showPreview && value && (
        <div className="p-4 bg-card border border-border rounded-lg">
          <div className="text-xs font-semibold text-muted-foreground mb-2 flex items-center gap-2">
            <Eye className="w-3 h-3" />
            Preview
          </div>
          <MarkdownMessage content={value} theme="dark" />
        </div>
      )}

      {/* Code Editor Dialog */}
      <CodeEditorDialog
        isOpen={showCodeEditor}
        onClose={() => setShowCodeEditor(false)}
        onInsert={handleCodeInsert}
      />
    </div>
  );
}

