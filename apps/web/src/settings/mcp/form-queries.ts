import {
  type CreateMcpServer,
  type ImportMcpServers,
  mcpServerSchema,
  mcpServersSchema,
  mcpTestResultSchema,
  previewMcpImportSchema,
  type TestMcp,
} from "@chagent/shared";
import { useMutation } from "@tanstack/react-query";
import { api } from "../../lib/api.ts";
import { mcpPath, useReloadMcp } from "./queries.ts";

/** "Test the connection" of a remote server before saving it. */
export function useTestMcp(workspaceId: string) {
  return useMutation({
    mutationFn: (config: TestMcp) =>
      api(mcpPath(workspaceId, "mcp-test"), mcpTestResultSchema, {
        body: config,
      }),
  });
}

export function useCreateMcpServer(workspaceId: string) {
  const reload = useReloadMcp(workspaceId);
  return useMutation({
    mutationFn: (input: CreateMcpServer) =>
      api(mcpPath(workspaceId, "mcp-servers"), mcpServerSchema, {
        body: input,
      }),
    onSuccess: reload,
  });
}

/** What a pasted configuration holds, before importing it. */
export function usePreviewMcpImport(workspaceId: string) {
  return useMutation({
    mutationFn: (text: string) =>
      api(
        mcpPath(workspaceId, "mcp-servers/import/preview"),
        previewMcpImportSchema,
        { body: { text } },
      ),
  });
}

export function useImportMcpServers(workspaceId: string) {
  const reload = useReloadMcp(workspaceId);
  return useMutation({
    mutationFn: (input: ImportMcpServers) =>
      api(mcpPath(workspaceId, "mcp-servers/import"), mcpServersSchema, {
        body: input,
      }),
    onSuccess: reload,
  });
}
