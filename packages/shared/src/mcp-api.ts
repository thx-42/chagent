import { z } from "zod";
import { agentAppearanceSchema } from "./appearance.ts";
import {
  agentMcpSchema,
  mcpRemoteConfigSchema,
  mcpServerSchema,
  mcpToolSchema,
} from "./mcp.ts";

/** A server as the settings show it. */
export const mcpServerStatusSchema = mcpServerSchema.extend({
  /** `connect`: a human must (re)authorize it. */
  state: z.enum(["connected", "connect", "error", "unchecked"]),
  tools: z.array(mcpToolSchema),
});

export const mcpServerListSchema = z.object({
  servers: z.array(mcpServerStatusSchema),
});

/** Where to send the human; null when nothing was needed from them. */
/** `messageId`: the chat card the sign-in starts from, to return to it. */
export const startConnectSchema = z.strictObject({
  messageId: z.string().min(1).max(100).optional(),
});

export const mcpConnectSchema = z.object({ url: z.string().nullable() });

/** "Test the connection" of a remote server before adding it. */
export const testMcpSchema = mcpRemoteConfigSchema;
export const mcpTestResultSchema = z.object({ tools: z.number().int() });

export const mcpAccessSchema = z.object({
  agents: z.array(
    z.object({
      memberId: z.string(),
      agentId: z.string(),
      handle: z.string(),
      name: z.string(),
      appearance: agentAppearanceSchema,
      computer: z.boolean(),
      access: z.enum(["full", "ask"]),
      mcp: z.array(agentMcpSchema),
    }),
  ),
});

export const setMcpAccessSchema = z.strictObject({
  mcp: z.array(agentMcpSchema).max(64),
});

export type McpServerStatus = z.infer<typeof mcpServerStatusSchema>;
export type McpServerList = z.infer<typeof mcpServerListSchema>;
export type McpAccessList = z.infer<typeof mcpAccessSchema>;
export type SetMcpAccess = z.infer<typeof setMcpAccessSchema>;
export type TestMcp = z.infer<typeof testMcpSchema>;
