import { randomUUID } from "node:crypto";
import { mkdir, utimes, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import { createTestDatabase } from "../db/testing.ts";
import { searchNotes } from "./library-index.ts";
import { deleteNote, writeNote } from "./library-store.ts";

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
let dataDir: string;
let workspaceId: string;

beforeEach(async () => {
  testDb = await createTestDatabase();
  dataDir = dirname(testDb.filePath);
  workspaceId = randomUUID();
});

afterEach(async () => {
  await testDb.cleanup();
});

function noteFile(path: string): string {
  return join(dataDir, "workspaces", workspaceId, "library", `${path}.md`);
}

test("finds a note without diacritics and returns a snippet", async () => {
  await writeNote(dataDir, workspaceId, {
    path: "Voyages/Thaïlande",
    body: "Les plages de Thaïlande sont belles.",
    by: "teo",
  });

  const hits = await searchNotes(testDb.db, dataDir, workspaceId, "thailande");
  expect(hits).toHaveLength(1);
  expect(hits[0]).toMatchObject({
    path: "Voyages/Thaïlande",
    title: "Thaïlande",
  });
  expect(hits[0]?.snippet).toContain("Thaïlande");
  expect(await searchNotes(testDb.db, dataDir, workspaceId, "  ")).toEqual([]);
});

test("reindexes a note edited directly on disk", async () => {
  await writeNote(dataDir, workspaceId, {
    path: "Voyage",
    body: "premier texte",
    by: "teo",
  });
  expect(
    (await searchNotes(testDb.db, dataDir, workspaceId, "premier")).map(
      (hit) => hit.path,
    ),
  ).toEqual(["Voyage"]);

  const file = noteFile("Voyage");
  await mkdir(dirname(file), { recursive: true });
  await writeFile(
    file,
    "---\nmodified_by: externe\n---\nsecond texte unique",
    "utf8",
  );
  const later = new Date(Date.now() + 5000);
  await utimes(file, later, later);

  expect(
    (await searchNotes(testDb.db, dataDir, workspaceId, "second")).map(
      (hit) => hit.path,
    ),
  ).toEqual(["Voyage"]);
  expect(await searchNotes(testDb.db, dataDir, workspaceId, "premier")).toEqual(
    [],
  );
});

test("drops a note deleted from disk", async () => {
  await writeNote(dataDir, workspaceId, {
    path: "Éphémère",
    body: "mot unique zébulon",
    by: "teo",
  });
  expect(
    await searchNotes(testDb.db, dataDir, workspaceId, "zebulon"),
  ).toHaveLength(1);

  await deleteNote(dataDir, workspaceId, "Éphémère");
  expect(await searchNotes(testDb.db, dataDir, workspaceId, "zebulon")).toEqual(
    [],
  );
});

test("keeps workspaces apart", async () => {
  const otherWorkspace = randomUUID();
  await writeNote(dataDir, workspaceId, {
    path: "Privée",
    body: "secret partagé",
    by: "teo",
  });
  expect(
    await searchNotes(testDb.db, dataDir, otherWorkspace, "secret"),
  ).toEqual([]);
  expect(
    await searchNotes(testDb.db, dataDir, workspaceId, "secret"),
  ).toHaveLength(1);
});
