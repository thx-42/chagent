import { useCallback, useState } from "react";

/** The paths whose buffer holds changes not yet saved. */
export function useDirtyPaths() {
  const [dirty, setDirty] = useState<ReadonlySet<string>>(new Set());
  const markDirty = useCallback((path: string, value: boolean) => {
    setDirty((old) => {
      if (old.has(path) === value) return old;
      const next = new Set(old);
      if (value) next.add(path);
      else next.delete(path);
      return next;
    });
  }, []);
  return { dirty, markDirty };
}
