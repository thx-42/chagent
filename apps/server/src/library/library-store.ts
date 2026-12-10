import { lstat, stat } from "node:fs/promises";
import type { LibraryGraph, Note, NoteLink, NoteSummary } from "@felis/shared";
import { z } from "zod";
import {
  deleteNoteFile,
  exists,
  invalid,
  isNotFound,
  libraryRoot,
  listNoteFiles,
  type NoteContent,
  noteFilePath,
  notFound,
  readExistingHeader,
  readNoteContent,
  serializeNoteContent,
  titleOf,
  writeNoteContent,
} from "./note-file.ts";
import { mapWikilinks, resolveLink, wikilinksOf } from "./wikilinks.ts";

const bodySchema = z.string().max(200_000);
const authorSchema = z.string().min(1).max(200);

function modifiedByOf(header: Record<string, unknown>): string | null {
  const value = header.modified_by;
  return typeof value === "string" ? value : null;
}

function summaryOf(
  path: string,
  mtimeMs: number,
  header: Record<string, unknown>,
): NoteSummary {
  return {
    path,
    title: titleOf(path),
    updatedAt: new Date(mtimeMs).toISOString(),
    modifiedBy: modifiedByOf(header),
  };
}

function summaryFrom(path: string, content: NoteContent): NoteSummary {
  return summaryOf(path, content.mtimeMs, content.header);
}

export async function listNotes(
  dataDir: string,
  workspaceId: string,
): Promise<NoteSummary[]> {
  const files = await listNoteFiles(dataDir, workspaceId);
  return Promise.all(
    files.map(async (file) => {
      const content = await readNoteContent(dataDir, workspaceId, file.path);
      return summaryFrom(file.path, content);
    }),
  );
}

export async function readNote(
  dataDir: string,
  workspaceId: string,
  path: string,
): Promise<Note> {
  const content = await readNoteContent(dataDir, workspaceId, path);
  const files = await listNoteFiles(dataDir, workspaceId);
  const paths = files.map((file) => file.path);
  const links: NoteLink[] = wikilinksOf(content.body).map((target) => ({
    target,
    path: resolveLink(target, paths),
  }));
  const backlinks: NoteSummary[] = [];
  for (const file of files) {
    if (file.path === path) continue;
    const other = await readNoteContent(dataDir, workspaceId, file.path);
    const pointsHere = wikilinksOf(other.body).some(
      (target) => resolveLink(target, paths) === path,
    );
    if (pointsHere) backlinks.push(summaryFrom(file.path, other));
  }
  return {
    ...summaryFrom(path, content),
    body: content.body,
    backlinks,
    links,
  };
}

export async function writeNote(
  dataDir: string,
  workspaceId: string,
  input: { path: string; body: string; by: string; create?: boolean },
): Promise<NoteSummary> {
  const root = libraryRoot(dataDir, workspaceId);
  const filePath = noteFilePath(root, input.path);
  if (!bodySchema.safeParse(input.body).success) {
    throw invalid("noteTooLarge", { path: input.path });
  }
  if (!authorSchema.safeParse(input.by).success) {
    throw invalid("noteInvalidAuthor", { path: input.path });
  }
  // The disk decides what "the same name" is: it ignores case on macOS.
  if (input.create && (await stat(filePath).catch(() => undefined))) {
    throw exists(input.path);
  }
  const header = {
    ...(await readExistingHeader(root, input.path)),
    modified_by: input.by,
  };
  await writeNoteContent(
    root,
    input.path,
    serializeNoteContent(header, input.body),
  );
  let info: Awaited<ReturnType<typeof stat>>;
  try {
    info = await stat(filePath);
  } catch (cause) {
    throw invalid("noteUnreadable", { path: input.path }, cause);
  }
  return summaryOf(input.path, info.mtimeMs, header);
}

function replacedInner(
  inner: string,
  from: string,
  to: string,
  oldPaths: string[],
): string {
  const aliasIndex = inner.indexOf("|");
  const main = aliasIndex === -1 ? inner : inner.slice(0, aliasIndex);
  const alias = aliasIndex === -1 ? "" : inner.slice(aliasIndex);
  const sectionIndex = main.indexOf("#");
  const target = sectionIndex === -1 ? main : main.slice(0, sectionIndex);
  const section = sectionIndex === -1 ? "" : main.slice(sectionIndex);
  if (resolveLink(target, oldPaths) !== from) return inner;
  return `${target.includes("/") ? to : titleOf(to)}${section}${alias}`;
}

async function rewriteIncomingLinks(
  dataDir: string,
  workspaceId: string,
  from: string,
  to: string,
  oldPaths: string[],
): Promise<void> {
  const root = libraryRoot(dataDir, workspaceId);
  for (const path of oldPaths) {
    if (path === from) continue;
    const content = await readNoteContent(dataDir, workspaceId, path);
    const body = mapWikilinks(content.body, (inner) =>
      replacedInner(inner, from, to, oldPaths),
    );
    if (body === content.body) continue;
    await writeNoteContent(
      root,
      path,
      serializeNoteContent(content.header, body),
    );
  }
}

export async function renameNote(
  dataDir: string,
  workspaceId: string,
  from: string,
  to: string,
): Promise<void> {
  const root = libraryRoot(dataDir, workspaceId);
  const target = noteFilePath(root, to);
  const oldPaths = (await listNoteFiles(dataDir, workspaceId)).map(
    (file) => file.path,
  );
  if (!oldPaths.includes(from)) throw notFound(from);
  try {
    await lstat(target);
    throw exists(to);
  } catch (cause) {
    if (!isNotFound(cause)) throw cause;
  }
  const source = await readNoteContent(dataDir, workspaceId, from);
  await writeNoteContent(
    root,
    to,
    serializeNoteContent(source.header, source.body),
  );
  await deleteNoteFile(root, from);
  await rewriteIncomingLinks(dataDir, workspaceId, from, to, oldPaths);
}

export async function deleteNote(
  dataDir: string,
  workspaceId: string,
  path: string,
): Promise<void> {
  await deleteNoteFile(libraryRoot(dataDir, workspaceId), path);
}

export async function noteGraph(
  dataDir: string,
  workspaceId: string,
  path: string,
): Promise<LibraryGraph> {
  const note = await readNote(dataDir, workspaceId, path);
  const nodes = new Map<string, { path: string | null; title: string }>();
  const edges = new Map<string, { from: string; to: string }>();
  const addNode = (node: { path: string | null; title: string }) => {
    nodes.set(node.path ?? `missing:${node.title.toLowerCase()}`, node);
  };
  const addEdge = (from: string, to: string) => {
    edges.set(`${from}\u0000${to}`, { from, to });
  };
  addNode({ path: note.path, title: note.title });
  for (const link of note.links) {
    const node = {
      path: link.path,
      title: link.path === null ? link.target : titleOf(link.path),
    };
    addNode(node);
    addEdge(note.title, node.title);
  }
  for (const backlink of note.backlinks) {
    addNode({ path: backlink.path, title: backlink.title });
    addEdge(backlink.title, note.title);
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}
