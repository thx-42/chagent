export type TreeNode =
  | { kind: "file"; name: string; path: string }
  | { kind: "dir"; name: string; path: string; children: TreeNode[] };

type Dir = Extract<TreeNode, { kind: "dir" }>;

function byKindThenName(a: TreeNode, b: TreeNode): number {
  if (a.kind !== b.kind) return a.kind === "dir" ? -1 : 1;
  return a.name.localeCompare(b.name, "en", { numeric: true });
}

function sortTree(nodes: TreeNode[]): void {
  nodes.sort(byKindThenName);
  for (const node of nodes) if (node.kind === "dir") sortTree(node.children);
}

/** Builds the folders from the flat list of paths; folders first, then by name. */
export function buildTree(paths: readonly string[]): TreeNode[] {
  const root: Dir = { kind: "dir", name: "", path: "", children: [] };
  const dirs = new Map<string, Dir>([["", root]]);
  for (const path of paths) {
    const parts = path.split("/");
    let parent = root;
    parts.slice(0, -1).forEach((name, index) => {
      const dirPath = parts.slice(0, index + 1).join("/");
      let dir = dirs.get(dirPath);
      if (dir === undefined) {
        dir = { kind: "dir", name, path: dirPath, children: [] };
        dirs.set(dirPath, dir);
        parent.children.push(dir);
      }
      parent = dir;
    });
    parent.children.push({
      kind: "file",
      name: parts[parts.length - 1] ?? path,
      path,
    });
  }
  sortTree(root.children);
  return root.children;
}
