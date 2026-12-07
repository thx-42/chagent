import { loader } from "@monaco-editor/react";
import * as monaco from "monaco-editor";
import editorWorker from "monaco-editor/editor/editor.worker?worker";
import cssWorker from "monaco-editor/language/css/css.worker?worker";
import htmlWorker from "monaco-editor/language/html/html.worker?worker";
import jsonWorker from "monaco-editor/language/json/json.worker?worker";
import tsWorker from "monaco-editor/language/typescript/ts.worker?worker";
import { chagentTheme, themeName } from "./monaco-theme.ts";

const workers: Record<string, new () => Worker> = {
  css: cssWorker,
  scss: cssWorker,
  less: cssWorker,
  html: htmlWorker,
  json: jsonWorker,
  typescript: tsWorker,
  javascript: tsWorker,
};

/** Monaco and its workers come from our own bundle, never from a CDN. */
let ready = false;
export function setupMonaco(): void {
  if (ready) return;
  ready = true;
  self.MonacoEnvironment = {
    getWorker: (_id, label) => new (workers[label] ?? editorWorker)(),
  };
  loader.config({ monaco });
  monaco.editor.defineTheme(themeName, chagentTheme);
  // No semantic diagnostics: Monaco does not see node_modules (D-140).
  for (const defaults of [
    monaco.typescript.typescriptDefaults,
    monaco.typescript.javascriptDefaults,
  ]) {
    defaults.setDiagnosticsOptions({
      noSemanticValidation: true,
      noSyntaxValidation: true,
    });
  }
}
