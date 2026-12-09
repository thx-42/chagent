/** A note's path from the folder and the name a person typed. */
export function notePath(folder: string, name: string): string {
  const folders = folder
    .split("/")
    .map((part) => part.trim())
    .filter((part) => part !== "");
  return [...folders, name.trim()].join("/");
}

/** Every folder the notes sit in, parents included, in order. */
export function noteFolders(paths: readonly string[]): string[] {
  const folders = new Set<string>();
  for (const path of paths) {
    const parts = path.split("/");
    for (let end = 1; end < parts.length; end += 1) {
      folders.add(parts.slice(0, end).join("/"));
    }
  }
  return [...folders].sort();
}
