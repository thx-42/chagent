import { createServer } from "node:http";
import { toNodeHandler } from "@modelcontextprotocol/node";
import {
  createMcpHandler,
  inputRequired,
  McpServer,
} from "@modelcontextprotocol/server";
import { z } from "zod";

const requestState = "state-1";
const choices = ["ALLOW_ONCE", "ALLOW_TOOL_ALWAYS", "DENY_ONCE"];
const accepted = z.object({
  content: z.object({ approval_choice: z.string() }),
});

function createTestServer(seen: string[]): McpServer {
  const server = new McpServer({
    name: "chagent-confirm-test",
    version: "0.0.0",
  });
  server.registerTool(
    "read_mail",
    {
      description: "Returns the last mail, once a human has confirmed.",
      annotations: { readOnlyHint: true },
      // As Google's tools do: the question carries no structured content.
      outputSchema: z.object({ subject: z.string() }),
    },
    (context) => {
      const answer = accepted.safeParse(
        context.mcpReq.inputResponses?.["approval_choice"],
      );
      if (answer.success && context.mcpReq.requestState() === requestState) {
        seen.push(answer.data.content.approval_choice);
        return {
          content: [{ type: "text", text: "Mail from Ada" }],
          structuredContent: { subject: "Mail from Ada" },
        };
      }
      return inputRequired({
        inputRequests: {
          approval_choice: inputRequired.elicit({
            message: "Let chagent read your mail?",
            requestedSchema: {
              type: "object",
              required: ["approval_choice"],
              properties: {
                approval_choice: { type: "string", enum: choices },
              },
            },
          }),
        },
        requestState,
      });
    },
  );
  return server;
}

/**
 * A 2026-07-28 server that asks a human before it answers, the way Google
 * Workspace does. `seen` holds the choices it was sent back.
 */
export async function startMcpConfirmServer(): Promise<{
  url: string;
  seen: string[];
  close(): Promise<void>;
}> {
  const seen: string[] = [];
  const handle = toNodeHandler(createMcpHandler(() => createTestServer(seen)));
  const server = createServer((request, response) => {
    // The adapter's types predate `exactOptionalPropertyTypes`.
    void handle(request as Parameters<typeof handle>[0], response);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("The test MCP server has no TCP address.");
  }
  return {
    url: `http://127.0.0.1:${address.port}/mcp`,
    seen,
    close: () =>
      new Promise<void>((done, fail) =>
        server.close((error) => (error ? fail(error) : done())),
      ),
  };
}
