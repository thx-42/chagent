import type { ArtifactFile, ArtifactKind } from "@chagent/shared";
import { afterEach, beforeEach, expect, test } from "vitest";
import {
  artifact,
  artifactBlob,
  artifactFile,
  artifactVersion,
} from "../db/artifact-schema.ts";
import type { Database } from "../db/database.ts";
import { newId } from "../db/id.ts";
import { workspace } from "../db/schema.ts";
import { createTestDatabase } from "../db/testing.ts";
import { AppError } from "../errors.ts";
import {
  createArtifact,
  deleteArtifact,
  getArtifact,
  readFiles,
} from "./artifact-store.ts";
import { publishVersion, restoreVersion } from "./publish.ts";

let db: Database;
let workspaceId: string;
let cleanup: () => Promise<void>;

beforeEach(async () => {
  const opened = await createTestDatabase();
  db = opened.db;
  cleanup = opened.cleanup;
  workspaceId = newId();
  db.insert(workspace)
    .values({
      id: workspaceId,
      name: "Atelier",
      icon: "A",
      locale: "fr",
      timezone: "UTC",
      createdAt: new Date(),
    })
    .run();
});

afterEach(async () => {
  await cleanup();
});

function file(path: string, content: string): ArtifactFile {
  return { path, content };
}

function make(
  kind: ArtifactKind,
  files: ArtifactFile[],
  title = "Demo",
): ReturnType<typeof createArtifact> {
  return createArtifact(db, {
    workspaceId,
    kind,
    title,
    visibility: "workspace",
    authorMemberId: null,
    threadId: null,
    ownerUserId: null,
    files,
  });
}

function createApp(
  files: ArtifactFile[] = [
    file("index.html", "<p>v1</p>"),
    file("app.js", "let a = 1;"),
  ],
): ReturnType<typeof createArtifact> {
  return make("app", files);
}

function codeOf(run: () => unknown): string | undefined {
  try {
    run();
  } catch (error) {
    return error instanceof AppError ? error.code : undefined;
  }
  return undefined;
}

test("creates an app with its first version", () => {
  const app = createApp();
  expect(app.version).toBe(1);
  expect(app.slug).toMatch(/^[0-9A-Za-z]{16}$/);
  expect(readFiles(db, app.id, 1)).toEqual([
    file("app.js", "let a = 1;"),
    file("index.html", "<p>v1</p>"),
  ]);
});

test("publishes edits without copying unchanged blobs", () => {
  const app = createApp();
  const second = publishVersion(db, app.id, {
    baseVersion: 1,
    authorMemberId: null,
    edits: [{ path: "index.html", oldText: "v1", newText: "v2" }],
  });
  expect(second.version).toBe(2);
  expect(readFiles(db, app.id, 1)).toEqual([
    file("app.js", "let a = 1;"),
    file("index.html", "<p>v1</p>"),
  ]);
  expect(readFiles(db, app.id, 2)).toEqual([
    file("app.js", "let a = 1;"),
    file("index.html", "<p>v2</p>"),
  ]);
  expect(db.select().from(artifactBlob).all()).toHaveLength(3);
});

test("refuses a stale base version", () => {
  const app = createApp();
  publishVersion(db, app.id, {
    baseVersion: 1,
    authorMemberId: null,
    edits: [{ path: "index.html", oldText: "v1", newText: "v2" }],
  });
  expect(
    codeOf(() =>
      publishVersion(db, app.id, {
        baseVersion: 1,
        authorMemberId: null,
        edits: [{ path: "index.html", oldText: "v2", newText: "v3" }],
      }),
    ),
  ).toBe("ARTIFACT_CONFLICT");
});

test("refuses a missing or ambiguous edit and publishes nothing", () => {
  const app = createApp([file("index.html", "aa")]);
  expect(
    codeOf(() =>
      publishVersion(db, app.id, {
        baseVersion: 1,
        authorMemberId: null,
        edits: [{ path: "index.html", oldText: "zz", newText: "b" }],
      }),
    ),
  ).toBe("ARTIFACT_EDIT_NOT_FOUND");
  expect(
    codeOf(() =>
      publishVersion(db, app.id, {
        baseVersion: 1,
        authorMemberId: null,
        edits: [{ path: "index.html", oldText: "a", newText: "b" }],
      }),
    ),
  ).toBe("ARTIFACT_EDIT_AMBIGUOUS");
  expect(getArtifact(db, app.id)?.version).toBe(1);
});

test("inserts a replacement containing dollar signs literally", () => {
  const app = createApp([file("index.html", "price X")]);
  publishVersion(db, app.id, {
    baseVersion: 1,
    authorMemberId: null,
    edits: [{ path: "index.html", oldText: "X", newText: "$& is literal" }],
  });
  expect(readFiles(db, app.id, 2)).toEqual([
    file("index.html", "price $& is literal"),
  ]);
});

test("checks a design's canvas and its boards", () => {
  const canvas = JSON.stringify({
    boards: [{ file: "home.html", title: "Home", x: 0, y: 0, w: 400, h: 300 }],
  });
  expect(codeOf(() => make("design", [file("canvas.json", canvas)]))).toBe(
    "ARTIFACT_MISSING_BOARD",
  );
  const design = make("design", [
    file("canvas.json", canvas),
    file("home.html", "<p>hi</p>"),
  ]);
  expect(design.version).toBe(1);
});

test("requires an app index and refuses an unchanged version", () => {
  expect(codeOf(() => createApp([file("main.js", "x")]))).toBe(
    "ARTIFACT_MISSING_INDEX",
  );
  const app = createApp();
  expect(
    codeOf(() =>
      publishVersion(db, app.id, { baseVersion: 1, authorMemberId: null }),
    ),
  ).toBe("ARTIFACT_UNCHANGED");
});

test("restores the files of an earlier version", () => {
  const app = createApp([file("index.html", "one")]);
  publishVersion(db, app.id, {
    baseVersion: 1,
    authorMemberId: null,
    edits: [{ path: "index.html", oldText: "one", newText: "two" }],
  });
  publishVersion(db, app.id, {
    baseVersion: 2,
    authorMemberId: null,
    edits: [{ path: "index.html", oldText: "two", newText: "three" }],
  });
  const restored = restoreVersion(db, app.id, 1, null);
  expect(restored.version).toBe(4);
  expect(readFiles(db, app.id, 4)).toEqual([file("index.html", "one")]);
});

test("deletes an artifact and its orphan blobs", () => {
  const app = createApp();
  publishVersion(db, app.id, {
    baseVersion: 1,
    authorMemberId: null,
    edits: [{ path: "index.html", oldText: "v1", newText: "v2" }],
  });
  deleteArtifact(db, app.id);
  expect(db.select().from(artifact).all()).toHaveLength(0);
  expect(db.select().from(artifactVersion).all()).toHaveLength(0);
  expect(db.select().from(artifactFile).all()).toHaveLength(0);
  expect(db.select().from(artifactBlob).all()).toHaveLength(0);
});
