import type { editor } from "monaco-editor";

/**
 * The editor's colours, taken from the mockup (Code-editeur). Monaco draws on a canvas and in
 * its own CSS, so it cannot read our CSS variables: this file is the one place where the
 * colours are written by hand (D-148).
 */
export const themeName = "chagent";

export const chagentTheme: editor.IStandaloneThemeData = {
  base: "vs-dark",
  inherit: true,
  rules: [
    { token: "", foreground: "d4d4d8" },
    { token: "keyword", foreground: "c4a7ff" },
    { token: "string", foreground: "9ee6b8" },
    { token: "entity.name.function", foreground: "7b93ff" },
    { token: "support.function", foreground: "7b93ff" },
    { token: "type", foreground: "7dd3fc" },
    { token: "type.identifier", foreground: "7dd3fc" },
    { token: "number", foreground: "f9c78b" },
    { token: "comment", foreground: "6b6b74", fontStyle: "italic" },
  ],
  colors: {
    "editor.background": "#0b0b0d",
    "editor.foreground": "#d4d4d8",
    "editor.lineHighlightBackground": "#ffffff08",
    "editorLineNumber.foreground": "#6b6b74",
    "editorLineNumber.activeForeground": "#d4d4d8",
    "editorGutter.background": "#0b0b0d",
    "editor.selectionBackground": "#7b93ff40",
    "editorCursor.foreground": "#7b93ff",
  },
};

export const editorFont = {
  fontFamily: "'Geist Mono Variable', 'Geist Mono', ui-monospace, monospace",
  fontSize: 13,
  lineHeight: 20,
} as const;
