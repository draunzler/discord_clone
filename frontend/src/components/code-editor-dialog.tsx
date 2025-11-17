"use client";

import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import {
  X,
  Code,
  Copy,
  Check,
  Download,
  Upload,
  Maximize2,
  Minimize2,
  Play,
  Settings,
} from "lucide-react";
import dynamic from "next/dynamic";

// Dynamically import Monaco Editor to avoid SSR issues
const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="flex items-center justify-center h-full bg-[#1e1e1e]">
      <div className="text-center">
        <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
        <p className="text-muted-foreground">Loading Editor...</p>
      </div>
    </div>
  ),
});

interface CodeEditorDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onInsert?: (code: string, language: string) => void;
  initialCode?: string;
  initialLanguage?: string;
}

interface LanguageOption {
  id: string;
  name: string;
  extension: string;
  template: string;
}

const LANGUAGES: LanguageOption[] = [
  { id: "javascript", name: "JavaScript", extension: ".js", template: "// JavaScript code\nconsole.log('Hello, World!');" },
  { id: "typescript", name: "TypeScript", extension: ".ts", template: "// TypeScript code\nconst greeting: string = 'Hello, World!';\nconsole.log(greeting);" },
  { id: "python", name: "Python", extension: ".py", template: "# Python code\nprint('Hello, World!')" },
  { id: "java", name: "Java", extension: ".java", template: "// Java code\npublic class Main {\n    public static void main(String[] args) {\n        System.out.println(\"Hello, World!\");\n    }\n}" },
  { id: "cpp", name: "C++", extension: ".cpp", template: "// C++ code\n#include <iostream>\n\nint main() {\n    std::cout << \"Hello, World!\" << std::endl;\n    return 0;\n}" },
  { id: "c", name: "C", extension: ".c", template: "// C code\n#include <stdio.h>\n\nint main() {\n    printf(\"Hello, World!\\n\");\n    return 0;\n}" },
  { id: "csharp", name: "C#", extension: ".cs", template: "// C# code\nusing System;\n\nclass Program {\n    static void Main() {\n        Console.WriteLine(\"Hello, World!\");\n    }\n}" },
  { id: "go", name: "Go", extension: ".go", template: "// Go code\npackage main\n\nimport \"fmt\"\n\nfunc main() {\n    fmt.Println(\"Hello, World!\")\n}" },
  { id: "rust", name: "Rust", extension: ".rs", template: "// Rust code\nfn main() {\n    println!(\"Hello, World!\");\n}" },
  { id: "php", name: "PHP", extension: ".php", template: "<?php\n// PHP code\necho \"Hello, World!\";\n?>" },
  { id: "ruby", name: "Ruby", extension: ".rb", template: "# Ruby code\nputs 'Hello, World!'" },
  { id: "swift", name: "Swift", extension: ".swift", template: "// Swift code\nprint(\"Hello, World!\")" },
  { id: "kotlin", name: "Kotlin", extension: ".kt", template: "// Kotlin code\nfun main() {\n    println(\"Hello, World!\")\n}" },
  { id: "html", name: "HTML", extension: ".html", template: "<!DOCTYPE html>\n<html>\n<head>\n    <title>Page Title</title>\n</head>\n<body>\n    <h1>Hello, World!</h1>\n</body>\n</html>" },
  { id: "css", name: "CSS", extension: ".css", template: "/* CSS code */\nbody {\n    font-family: Arial, sans-serif;\n    margin: 0;\n    padding: 20px;\n}" },
  { id: "scss", name: "SCSS", extension: ".scss", template: "// SCSS code\n$primary-color: #3498db;\n\nbody {\n    color: $primary-color;\n}" },
  { id: "json", name: "JSON", extension: ".json", template: "{\n  \"name\": \"example\",\n  \"version\": \"1.0.0\",\n  \"description\": \"Example JSON\"\n}" },
  { id: "yaml", name: "YAML", extension: ".yaml", template: "# YAML code\nname: example\nversion: 1.0.0\ndescription: Example YAML" },
  { id: "xml", name: "XML", extension: ".xml", template: "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<root>\n    <message>Hello, World!</message>\n</root>" },
  { id: "sql", name: "SQL", extension: ".sql", template: "-- SQL code\nSELECT * FROM users WHERE active = 1;" },
  { id: "markdown", name: "Markdown", extension: ".md", template: "# Markdown\n\nThis is **bold** and this is *italic*\n\n```javascript\nconst code = 'example';\n```" },
  { id: "bash", name: "Bash", extension: ".sh", template: "#!/bin/bash\n# Bash script\necho \"Hello, World!\"" },
  { id: "powershell", name: "PowerShell", extension: ".ps1", template: "# PowerShell script\nWrite-Host \"Hello, World!\"" },
  { id: "dockerfile", name: "Dockerfile", extension: "Dockerfile", template: "FROM node:18-alpine\nWORKDIR /app\nCOPY package*.json ./\nRUN npm install\nCOPY . .\nCMD [\"npm\", \"start\"]" },
  { id: "plaintext", name: "Plain Text", extension: ".txt", template: "Plain text content" },
];

export function CodeEditorDialog({
  isOpen,
  onClose,
  onInsert,
  initialCode = "",
  initialLanguage = "javascript",
}: CodeEditorDialogProps) {
  const [code, setCode] = useState(initialCode);
  const [language, setLanguage] = useState(initialLanguage);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fontSize, setFontSize] = useState(14);
  const [theme, setTheme] = useState<"vs-dark" | "light">("vs-dark");
  const [showSettings, setShowSettings] = useState(false);
  const editorRef = useRef<any>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (initialCode) setCode(initialCode);
    if (initialLanguage) setLanguage(initialLanguage);
  }, [initialCode, initialLanguage]);

  useEffect(() => {
    // Handle Escape key to close
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isFullscreen) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener("keydown", handleEscape);
      document.body.style.overflow = "hidden";
    }

    return () => {
      document.removeEventListener("keydown", handleEscape);
      document.body.style.overflow = "unset";
    };
  }, [isOpen, isFullscreen, onClose]);

  const handleLanguageChange = (newLanguage: string) => {
    const lang = LANGUAGES.find((l) => l.id === newLanguage);
    if (lang && !code) {
      setCode(lang.template);
    }
    setLanguage(newLanguage);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const lang = LANGUAGES.find((l) => l.id === language);
    const filename = `code${lang?.extension || ".txt"}`;
    const blob = new Blob([code], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      setCode(content);

      // Try to detect language from file extension
      const ext = file.name.split(".").pop()?.toLowerCase();
      const detectedLang = LANGUAGES.find((l) => l.extension.includes(`.${ext}`));
      if (detectedLang) {
        setLanguage(detectedLang.id);
      }
    };
    reader.readAsText(file);
  };

  const handleInsert = () => {
    if (onInsert) {
      onInsert(code, language);
    }
    onClose();
  };

  const handleEditorDidMount = (editor: any) => {
    editorRef.current = editor;
    editor.focus();

    // Add keyboard shortcuts
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      handleDownload();
    });
  };

  if (!isOpen) return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center ${
        isFullscreen ? "p-0" : "p-4"
      }`}
      style={{ backgroundColor: "rgba(0, 0, 0, 0.8)" }}
    >
      <div
        className={`bg-[#1e1e1e] rounded-lg shadow-2xl flex flex-col ${
          isFullscreen ? "w-full h-full" : "w-full max-w-7xl h-[90vh]"
        }`}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-700 bg-[#2d2d2d]">
          <div className="flex items-center gap-3">
            <Code className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold text-white">Code Editor</h2>
            
            {/* Language Selector */}
            <select
              value={language}
              onChange={(e) => handleLanguageChange(e.target.value)}
              className="ml-4 bg-[#3c3c3c] text-white border border-gray-600 rounded px-3 py-1.5 text-sm focus:outline-none focus:border-primary"
            >
              {LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            {/* Settings Toggle */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowSettings(!showSettings)}
              className="h-8 text-gray-300 hover:text-white"
              title="Settings"
            >
              <Settings className="w-4 h-4" />
            </Button>

            {/* File Upload */}
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={handleFileUpload}
              accept=".txt,.js,.ts,.py,.java,.cpp,.c,.cs,.go,.rs,.php,.rb,.swift,.kt,.html,.css,.scss,.json,.yaml,.xml,.sql,.md,.sh,.ps1"
            />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 text-gray-300 hover:text-white"
              title="Upload File"
            >
              <Upload className="w-4 h-4" />
            </Button>

            {/* Download */}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleDownload}
              className="h-8 text-gray-300 hover:text-white"
              title="Download (Ctrl+S)"
            >
              <Download className="w-4 h-4" />
            </Button>

            {/* Copy */}
            <Button
              variant="ghost"
              size="sm"
              onClick={handleCopy}
              className="h-8 text-gray-300 hover:text-white"
              title="Copy to Clipboard"
            >
              {copied ? (
                <Check className="w-4 h-4 text-green-500" />
              ) : (
                <Copy className="w-4 h-4" />
              )}
            </Button>

            {/* Fullscreen Toggle */}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="h-8 text-gray-300 hover:text-white"
              title="Toggle Fullscreen"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </Button>

            {/* Close */}
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="h-8 text-gray-300 hover:text-white"
              title="Close (Esc)"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Settings Panel */}
        {showSettings && (
          <div className="px-4 py-3 border-b border-gray-700 bg-[#252526] flex items-center gap-6">
            <div className="flex items-center gap-2">
              <label className="text-sm text-gray-300">Font Size:</label>
              <input
                type="number"
                min="10"
                max="30"
                value={fontSize}
                onChange={(e) => setFontSize(Number(e.target.value))}
                className="w-16 bg-[#3c3c3c] text-white border border-gray-600 rounded px-2 py-1 text-sm"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm text-gray-300">Theme:</label>
              <select
                value={theme}
                onChange={(e) => setTheme(e.target.value as "vs-dark" | "light")}
                className="bg-[#3c3c3c] text-white border border-gray-600 rounded px-3 py-1 text-sm"
              >
                <option value="vs-dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </div>
          </div>
        )}

        {/* Editor */}
        <div className="flex-1 overflow-hidden">
          <MonacoEditor
            height="100%"
            language={language}
            value={code}
            onChange={(value) => setCode(value || "")}
            theme={theme}
            onMount={handleEditorDidMount}
            options={{
              fontSize,
              minimap: { enabled: true },
              scrollBeyondLastLine: false,
              wordWrap: "on",
              automaticLayout: true,
              tabSize: 2,
              insertSpaces: true,
              formatOnPaste: true,
              formatOnType: true,
              autoClosingBrackets: "always",
              autoClosingQuotes: "always",
              suggestOnTriggerCharacters: true,
              quickSuggestions: true,
              folding: true,
              lineNumbers: "on",
              renderLineHighlight: "all",
              cursorBlinking: "smooth",
              cursorSmoothCaretAnimation: "on",
              smoothScrolling: true,
              mouseWheelZoom: true,
            }}
          />
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-gray-700 bg-[#2d2d2d] flex items-center justify-between">
          <div className="flex items-center gap-4 text-xs text-gray-400">
            <span>Lines: {code.split("\n").length}</span>
            <span>Characters: {code.length}</span>
            <span>
              Language: {LANGUAGES.find((l) => l.id === language)?.name}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="h-8"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              onClick={handleInsert}
              className="h-8 bg-primary hover:bg-primary/90 text-white"
            >
              Insert Code
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}


