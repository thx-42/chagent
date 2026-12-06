import { readdir } from "node:fs/promises";
import { join } from "node:path";
import {
  agentBannerSchema,
  agentsSchema,
  handleAvailabilitySchema,
  meSchema,
  profileSchema,
  sidebarSchema,
  workspaceSchema,
} from "@chagent/shared";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createBrowser } from "../auth/testing/passkey-client.ts";
import { agent, handle, member, user } from "../db/schema.ts";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { createSignedInApp, testOrigin } from "./testing.ts";

// A real 1x1 PNG: the magic bytes are what matters here.
const png = new Uint8Array(
  Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=",
    "base64",
  ),
);

let server: Awaited<ReturnType<typeof createSignedInApp>>;

beforeEach(async () => {
  server = await createSignedInApp();
});

afterEach(async () => {
  await server.cleanup();
});

function putAvatar(
  bytes: Uint8Array,
  contentType = "image/png",
): Promise<Response> {
  return server.browser.get("/api/me/avatar", {
    method: "PUT",
    headers: { "content-type": contentType },
    body: bytes,
  });
}

function putBanner(
  bytes: Uint8Array,
  contentType = "image/png",
): Promise<Response> {
  return server.browser.get("/api/me/banner", {
    method: "PUT",
    headers: { "content-type": contentType },
    body: bytes,
  });
}

async function avatarFiles(): Promise<string[]> {
  return readdir(join(server.dataDir, "avatars"));
}

test("renames the signed-in user", async () => {
  const response = await server.browser.get("/api/me", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ displayName: "  Teo Renommé  " }),
  });
  expect(response.status).toBe(200);
  expect(profileSchema.parse(await response.json())).toMatchObject({
    handle: "teo",
    displayName: "Teo Renommé",
    avatarUrl: null,
  });
  const me = meSchema.parse(await (await server.browser.get("/api/me")).json());
  expect(me.user.displayName).toBe("Teo Renommé");
});

function patchMe(body: unknown): Promise<Response> {
  return server.browser.get("/api/me", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function available(name: string): Promise<boolean> {
  const response = await server.browser.get(`/api/handles/${name}`);
  return handleAvailabilitySchema.parse(await response.json()).available;
}

test("changes the handle and the description, freeing the old handle", async () => {
  const response = await patchMe({
    handle: "teo_b",
    description: "Je voyage.",
  });
  expect(profileSchema.parse(await response.json())).toMatchObject({
    handle: "teo_b",
    description: "Je voyage.",
  });
  expect(await available("teo")).toBe(true);
  expect(await available("teo_b")).toBe(false);
  server.db.insert(handle).values({ handle: "minou", agentId: "a1" }).run();
  const taken = await patchMe({ handle: "minou" });
  expect(taken.status).toBe(409);
  const cleared = profileSchema.parse(
    await (await patchMe({ description: "" })).json(),
  );
  expect(cleared).toMatchObject({ handle: "teo_b", description: null });
});

test("stores an avatar, serves it back byte for byte, and deletes it", async () => {
  const saved = await putAvatar(png);
  expect(saved.status).toBe(200);
  const { avatarUrl } = profileSchema.parse(await saved.json());
  expect(avatarUrl).toMatch(/^\/api\/avatars\/[A-Za-z0-9_-]+\.png$/);

  const served = await server.browser.get(avatarUrl ?? "");
  expect(served.status).toBe(200);
  expect(served.headers.get("content-type")).toBe("image/png");
  expect(served.headers.get("cache-control")).toContain("private");
  expect(new Uint8Array(await served.arrayBuffer())).toEqual(png);

  const account = server.db.select().from(user).get();
  expect(account?.image).toBe(avatarUrl?.split("/").at(-1));
  expect(account?.image).not.toContain("/");

  const deleted = await server.browser.get("/api/me/avatar", {
    method: "DELETE",
  });
  expect(deleted.status).toBe(200);
  expect(profileSchema.parse(await deleted.json()).avatarUrl).toBeNull();
  expect((await server.browser.get(avatarUrl ?? "")).status).toBe(404);
  expect(await avatarFiles()).toEqual([]);
});

test("stores a banner, serves it back byte for byte, and deletes it", async () => {
  const saved = await putBanner(png);
  expect(saved.status).toBe(200);
  const { bannerUrl } = profileSchema.parse(await saved.json());
  expect(bannerUrl).toMatch(/^\/api\/avatars\/[A-Za-z0-9_-]+\.png$/);

  const served = await server.browser.get(bannerUrl ?? "");
  expect(served.status).toBe(200);
  expect(served.headers.get("content-type")).toBe("image/png");
  expect(new Uint8Array(await served.arrayBuffer())).toEqual(png);

  const account = server.db.select().from(user).get();
  expect(account?.banner).toBe(bannerUrl?.split("/").at(-1));

  const deleted = await server.browser.get("/api/me/banner", {
    method: "DELETE",
  });
  expect(deleted.status).toBe(200);
  expect(profileSchema.parse(await deleted.json()).bannerUrl).toBeNull();
  expect((await server.browser.get(bannerUrl ?? "")).status).toBe(404);
  expect(server.db.select().from(user).get()?.banner).toBeNull();
});

test("refuses banner bytes that only claim to be a PNG", async () => {
  const response = await putBanner(new TextEncoder().encode("not a png"));
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ code: "INVALID_BANNER" });
  expect(server.db.select().from(user).get()?.banner).toBeNull();
});

test("replacing an avatar removes the previous file", async () => {
  const first = profileSchema.parse(await (await putAvatar(png)).json());
  const second = await putAvatar(png);
  const next = profileSchema.parse(await second.json());
  expect(next.avatarUrl).not.toBe(first.avatarUrl);
  expect((await server.browser.get(first.avatarUrl ?? "")).status).toBe(404);
  expect((await server.browser.get(next.avatarUrl ?? "")).status).toBe(200);
  expect(await avatarFiles()).toHaveLength(1);
});

test("refuses bytes that only claim to be a PNG", async () => {
  const response = await putAvatar(new TextEncoder().encode("not a png"));
  expect(response.status).toBe(422);
  expect(await response.json()).toMatchObject({ code: "INVALID_IMAGE" });
  expect(server.db.select().from(user).get()?.image).toBeNull();
});

test("refuses an image above 512 KiB", async () => {
  const bytes = new Uint8Array(512 * 1024 + 1);
  const response = await server.browser.get("/api/me/avatar", {
    method: "PUT",
    headers: {
      "content-type": "image/png",
      "content-length": String(bytes.length),
    },
    body: bytes,
  });
  expect(response.status).toBe(413);
  expect(await response.json()).toMatchObject({ code: "IMAGE_TOO_LARGE" });
});

test("rejects traversal in avatar names", async () => {
  const response = await server.browser.get(
    "/api/avatars/..%2F..%2Fetc%2Fpasswd.png",
  );
  expect(response.status).toBe(404);
});

test("exposes the avatar to other members in the sidebar", async () => {
  const workspace = workspaceSchema.parse(
    await (
      await server.browser.post("/api/workspaces", {
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Europe/Paris",
      })
    ).json(),
  );
  const { avatarUrl } = profileSchema.parse(
    await (await putAvatar(png)).json(),
  );
  const sidebar = sidebarSchema.parse(
    await (
      await server.browser.get(`/api/workspaces/${workspace.id}/sidebar`)
    ).json(),
  );
  expect(sidebar.members.find((m) => m.kind === "human")?.avatarUrl).toBe(
    avatarUrl,
  );
});

test("lets a member change an agent's banner and refuses a foreign owner", async () => {
  const { ws, agentId } = await workspaceWithMoka(server);
  const put = await server.browser.get(`/api/agents/${agentId}/banner`, {
    method: "PUT",
    headers: { "content-type": "image/png" },
    body: png,
  });
  expect(put.status).toBe(200);
  const { bannerUrl } = agentBannerSchema.parse(await put.json());
  expect(bannerUrl).toMatch(/^\/api\/avatars\/[A-Za-z0-9_-]+\.png$/);
  const agents = agentsSchema.parse(
    await (await server.browser.get("/api/agents")).json(),
  );
  expect(agents.agents.find((item) => item.id === agentId)?.bannerUrl).toBe(
    bannerUrl,
  );
  const sidebar = sidebarSchema.parse(
    await (await server.browser.get(`/api/workspaces/${ws}/sidebar`)).json(),
  );
  expect(
    sidebar.members.find((item) => item.agentId === agentId)?.bannerUrl,
  ).toBe(bannerUrl);

  server.db
    .insert(user)
    .values({
      id: "lea",
      name: "Léa",
      email: "lea@example.test",
      handle: "lea",
      createdAt: new Date(),
      updatedAt: new Date(),
    })
    .run();
  server.db
    .insert(member)
    .values({ id: "lea-seat", workspaceId: ws, userId: "lea", role: "member" })
    .run();
  server.db
    .update(agent)
    .set({ ownerUserId: "lea" })
    .where(eq(agent.id, agentId))
    .run();
  const refused = await server.browser.get(`/api/agents/${agentId}/banner`, {
    method: "PUT",
    headers: { "content-type": "image/png" },
    body: png,
  });
  expect(refused.status).toBe(404);
});

test("refuses anonymous profile and avatar requests", async () => {
  const anonymous = createBrowser(server.app, testOrigin);
  expect((await anonymous.get("/api/me/avatar")).status).toBe(401);
  const upload = await anonymous.get("/api/me/avatar", {
    method: "PUT",
    headers: { "content-type": "image/png" },
    body: png,
  });
  expect(upload.status).toBe(401);
  const rename = await anonymous.get("/api/me", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ displayName: "Intrus" }),
  });
  expect(rename.status).toBe(401);
});
