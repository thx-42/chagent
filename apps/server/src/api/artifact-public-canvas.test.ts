import { afterEach, expect, test } from "vitest";
import { z } from "zod";
import { createArtifact } from "../artifacts/artifact-store.ts";
import { workspaceWithMoka } from "../proactive/testing.ts";
import { scriptedModel } from "../runs/testing.ts";
import { createSignedInApp, testOrigin } from "./testing.ts";

let server: Awaited<ReturnType<typeof createSignedInApp>>;
afterEach(() => server.cleanup());

const opened = z.object({ contentUrl: z.string() });

test("a public design shows its boards, not the notes pinned beside them", async () => {
  server = await createSignedInApp({
    modelFactory: () => scriptedModel(["Salut."]),
  });
  const { ws } = await workspaceWithMoka(server);
  const canvas = {
    boards: [
      { file: "home.html", title: "Accueil", x: 0, y: 0, w: 1280, h: 800 },
    ],
    notes: [{ id: "n1", x: 0, y: 900, text: "Marge de 40 %, ne pas montrer" }],
  };
  const made = createArtifact(server.db, {
    workspaceId: ws,
    kind: "design",
    title: "Devis",
    visibility: "workspace",
    authorMemberId: null,
    threadId: null,
    ownerUserId: null,
    files: [
      { path: "canvas.json", content: JSON.stringify(canvas) },
      { path: "home.html", content: "<h1>Devis</h1>" },
    ],
  });
  const canvasAt = async (url: string) =>
    (await server.app.request(`${url}canvas.json`)).text();
  const own = await server.browser.get(`/api/artifacts/${made.id}`);
  expect(await canvasAt(opened.parse(await own.json()).contentUrl)).toContain(
    "ne pas montrer",
  );
  await server.browser.get(`/api/artifacts/${made.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ visibility: "public" }),
  });

  const visit = await server.app.request(`/api/public/artifacts/${made.slug}`, {
    headers: { origin: testOrigin },
  });
  const shown = await canvasAt(opened.parse(await visit.json()).contentUrl);

  expect(shown).toContain("Accueil");
  expect(shown).not.toContain("ne pas montrer");
});
