import { randomUUID } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, test } from "vitest";
import {
  deleteNote,
  listNotes,
  noteGraph,
  readNote,
  renameNote,
  writeNote,
} from "./library-store.ts";

let dataDir: string;
let workspaceId: string;

beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), "chagent-library-"));
  workspaceId = randomUUID();
});

afterEach(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

function noteFile(path: string): string {
  return join(dataDir, "workspaces", workspaceId, "library", `${path}.md`);
}

test("writes then reads a note with links and backlinks", async () => {
  await writeNote(dataDir, workspaceId, {
    path: "Voyages/Thaïlande",
    body: "# Thaïlande\n\nVoir [[Plages]] et [[Voyages/Bangkok|la capitale]].\n",
    by: "teo",
  });
  await writeNote(dataDir, workspaceId, {
    path: "Plages",
    body: "Retour à [[Thaïlande]].\n",
    by: "teo",
  });
  await writeNote(dataDir, workspaceId, {
    path: "Voyages/Bangkok",
    body: "Capitale.\n",
    by: "teo",
  });

  const note = await readNote(dataDir, workspaceId, "Voyages/Thaïlande");
  expect(note).toMatchObject({
    path: "Voyages/Thaïlande",
    title: "Thaïlande",
    modifiedBy: "teo",
    body: "# Thaïlande\n\nVoir [[Plages]] et [[Voyages/Bangkok|la capitale]].\n",
  });
  expect(note.links).toEqual([
    { target: "Plages", path: "Plages" },
    { target: "Voyages/Bangkok", path: "Voyages/Bangkok" },
  ]);
  expect(note.backlinks.map((backlink) => backlink.path)).toEqual(["Plages"]);

  const raw = await readFile(noteFile("Voyages/Thaïlande"), "utf8");
  expect(raw.startsWith("---\nmodified_by: teo\n---\n# Thaïlande")).toBe(true);
  expect(note.body).not.toContain("modified_by");
});

test("keeps the other YAML header keys when writing", async () => {
  const path = "notes/Journal";
  await mkdir(join(dataDir, "workspaces", workspaceId, "library", "notes"), {
    recursive: true,
  });
  await writeFile(
    noteFile(path),
    "---\ncreated: 2026-01-01\nmodified_by: ancien\n---\ncorps initial",
    "utf8",
  );

  await writeNote(dataDir, workspaceId, {
    path,
    body: "corps remplacé",
    by: "nouveau",
  });

  const raw = await readFile(noteFile(path), "utf8");
  expect(raw).toContain("created: 2026-01-01");
  expect(raw).toContain("modified_by: nouveau");
  expect(raw).not.toContain("modified_by: ancien");
  expect(raw.endsWith("corps remplacé")).toBe(true);
});

test("renames a note and updates incoming links, keeping alias and section", async () => {
  await writeNote(dataDir, workspaceId, {
    path: "Ancienne",
    body: "Le contenu.\n",
    by: "teo",
  });
  await writeNote(dataDir, workspaceId, {
    path: "Autre",
    body: "Voir [[Ancienne#Partie|alias]] et [[Ancienne]].\n",
    by: "teo",
  });

  await renameNote(dataDir, workspaceId, "Ancienne", "Nouvelle");

  expect((await readNote(dataDir, workspaceId, "Nouvelle")).body).toBe(
    "Le contenu.\n",
  );
  expect((await readNote(dataDir, workspaceId, "Autre")).body).toBe(
    "Voir [[Nouvelle#Partie|alias]] et [[Nouvelle]].\n",
  );
  await expect(
    readNote(dataDir, workspaceId, "Ancienne"),
  ).rejects.toMatchObject({ code: "NOTE_NOT_FOUND" });
});

test("refuses to rename over an existing note", async () => {
  await writeNote(dataDir, workspaceId, {
    path: "Une",
    body: "une",
    by: "teo",
  });
  await writeNote(dataDir, workspaceId, {
    path: "Deux",
    body: "deux",
    by: "teo",
  });
  await expect(
    renameNote(dataDir, workspaceId, "Une", "Deux"),
  ).rejects.toMatchObject({ code: "NOTE_EXISTS" });
  expect((await readNote(dataDir, workspaceId, "Deux")).body).toBe("deux");
});

test.each(["../x", "/etc/passwd", "Dossier\\x", ".cache/note"])(
  "refuses the path %s",
  async (path) => {
    await expect(
      writeNote(dataDir, workspaceId, { path, body: "x", by: "teo" }),
    ).rejects.toMatchObject({ code: "NOTE_INVALID" });
  },
);

test("refuses a note that escapes through a symbolic link", async () => {
  const outside = join(dataDir, "secret.md");
  await writeFile(outside, "secret", "utf8");
  await mkdir(join(dataDir, "workspaces", workspaceId, "library"), {
    recursive: true,
  });
  await symlink(outside, noteFile("Lien"));

  await expect(readNote(dataDir, workspaceId, "Lien")).rejects.toMatchObject({
    code: "NOTE_INVALID",
  });
});

test("lists notes by path and deletes empty folders", async () => {
  await writeNote(dataDir, workspaceId, {
    path: "Dossier/Note",
    body: "x",
    by: "teo",
  });
  await writeNote(dataDir, workspaceId, {
    path: "Alpha",
    body: "y",
    by: "teo",
  });
  expect(
    (await listNotes(dataDir, workspaceId)).map((note) => note.path),
  ).toEqual(["Alpha", "Dossier/Note"]);

  await deleteNote(dataDir, workspaceId, "Dossier/Note");
  await expect(
    stat(join(dataDir, "workspaces", workspaceId, "library", "Dossier")),
  ).rejects.toThrow();
  expect(
    (await listNotes(dataDir, workspaceId)).map((note) => note.path),
  ).toEqual(["Alpha"]);
});

test("builds a graph with targets, missing targets and backlinks", async () => {
  await writeNote(dataDir, workspaceId, {
    path: "A",
    body: "[[B]] et [[Absente]]",
    by: "teo",
  });
  await writeNote(dataDir, workspaceId, {
    path: "B",
    body: "retour [[A]]",
    by: "teo",
  });
  await writeNote(dataDir, workspaceId, {
    path: "C",
    body: "[[A]]",
    by: "teo",
  });

  const graph = await noteGraph(dataDir, workspaceId, "A");
  expect(graph.nodes).toEqual(
    expect.arrayContaining([
      { path: "A", title: "A" },
      { path: "B", title: "B" },
      { path: null, title: "Absente" },
      { path: "C", title: "C" },
    ]),
  );
  expect(graph.edges).toEqual(
    expect.arrayContaining([
      { from: "A", to: "B" },
      { from: "A", to: "Absente" },
      { from: "C", to: "A" },
    ]),
  );
});
