import { expect, test } from "vitest";
import { newId } from "./id.ts";
import { mcpServer, workspace } from "./schema.ts";
import { createTestDatabase } from "./testing.ts";

test("stores an MCP server config and refuses a duplicate name", async () => {
  const { db, cleanup } = await createTestDatabase();
  try {
    const workspaceId = newId();
    db.insert(workspace)
      .values({
        id: workspaceId,
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "UTC",
        createdAt: new Date(),
      })
      .run();
    const config = {
      kind: "remote" as const,
      url: "https://mcp.linear.app/sse",
      headers: { Authorization: "Bearer {{vault:linear}}" },
    };
    db.insert(mcpServer)
      .values({
        id: newId(),
        workspaceId,
        name: "linear",
        title: "Linear",
        config,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .run();

    const row = db.select().from(mcpServer).get();
    expect(row?.config).toEqual(config);

    expect(() =>
      db
        .insert(mcpServer)
        .values({
          id: newId(),
          workspaceId,
          name: "linear",
          title: "Other",
          config,
          createdAt: new Date(),
          updatedAt: new Date(),
        })
        .run(),
    ).toThrow();
  } finally {
    await cleanup();
  }
});
