/** The ids in order, with `movedId` placed before `beforeId`, or last. */
export function reordered(
  ids: readonly string[],
  movedId: string,
  beforeId: string | null,
): string[] {
  const others = ids.filter((id) => id !== movedId);
  const at = beforeId === null ? -1 : others.indexOf(beforeId);
  return others.toSpliced(at === -1 ? others.length : at, 0, movedId);
}
