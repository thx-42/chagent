import type { NoteSummary } from "@chagent/shared";

export type NoteTreeNote = {
  kind: "note";
  path: string;
  title: string;
};

export type NoteTreeFolder = {
  kind: "folder";
  name: string;
  path: string;
  children: NoteTreeNode[];
};

export type NoteTreeNode = NoteTreeFolder | NoteTreeNote;

function childFolder(
  nodes: NoteTreeNode[],
  name: string,
  path: string,
): NoteTreeNode[] {
  for (const node of nodes) {
    if (node.kind === "folder" && node.name === name) return node.children;
  }
  const folder: NoteTreeFolder = { kind: "folder", name, path, children: [] };
  nodes.push(folder);
  return folder.children;
}

function insert(nodes: NoteTreeNode[], note: NoteSummary): void {
  const segments = note.path.split("/");
  const folders = segments.slice(0, -1);
  let level = nodes;
  let trail = "";
  for (const segment of folders) {
    trail = trail === "" ? segment : `${trail}/${segment}`;
    level = childFolder(level, segment, trail);
  }
  level.push({ kind: "note", path: note.path, title: note.title });
}

function labelOf(node: NoteTreeNode): string {
  return node.kind === "folder" ? node.name : node.title;
}

function sortFolders(nodes: NoteTreeNode[], collator: Intl.Collator): void {
  nodes.sort((left, right) => {
    if (left.kind !== right.kind) return left.kind === "folder" ? -1 : 1;
    return collator.compare(labelOf(left), labelOf(right));
  });
  for (const node of nodes) {
    if (node.kind === "folder") sortFolders(node.children, collator);
  }
}

/**
 * Groups flat note summaries into folders, folders first and names sorted the
 * locale's way. Pure: the notes are never touched.
 */
export function buildTree(
  notes: readonly NoteSummary[],
  locale?: string,
): NoteTreeNode[] {
  const collator = new Intl.Collator(locale, {
    sensitivity: "base",
    numeric: true,
  });
  const roots: NoteTreeNode[] = [];
  for (const note of notes) insert(roots, note);
  sortFolders(roots, collator);
  return roots;
}
