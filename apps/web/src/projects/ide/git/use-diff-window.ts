import type { GitDiffLines } from "@chagent/shared";
import {
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  appendPage,
  type DiffWindow,
  prependPage,
  previousStart,
  readRange,
  windowEnd,
  windowOf,
} from "./git-diff-window.ts";
import { readDiffLines } from "./git-queries.ts";

type Target = {
  workspaceId: string;
  projectId: string;
  path: string;
  staged: boolean;
};

type State = {
  window: DiffWindow | null;
  binary: boolean;
  pending: boolean;
  error: unknown;
};

/**
 * A file's diff, read a page at a time: the first page at once, the others
 * when asked, never more than three pages held.
 */
export function useDiffWindow(target: Target) {
  const { workspaceId, projectId, path, staged } = target;
  const [state, setState] = useState<State>({
    window: null,
    binary: false,
    pending: true,
    error: null,
  });
  const alive = useRef(true);
  const read = useCallback(
    (start: number): Promise<GitDiffLines> =>
      readDiffLines(workspaceId, projectId, { path, staged, start }),
    [workspaceId, projectId, path, staged],
  );

  useEffect(() => {
    alive.current = true;
    read(0).then(
      (page) => {
        if (!alive.current) return;
        const first = { window: windowOf(page), binary: page.binary };
        setState({ ...first, pending: false, error: null });
      },
      (error: unknown) => {
        if (alive.current)
          setState((was) => ({ ...was, pending: false, error }));
      },
    );
    return () => {
      alive.current = false;
    };
  }, [read]);

  const run = (task: (window: DiffWindow) => Promise<DiffWindow>) => {
    const current = state.window;
    if (current === null || state.pending) return;
    setState((was) => ({ ...was, pending: true, error: null }));
    task(current).then(
      (window) => {
        if (alive.current)
          setState((was) => ({ ...was, window, pending: false }));
      },
      (error: unknown) => {
        if (alive.current)
          setState((was) => ({ ...was, pending: false, error }));
      },
    );
  };

  return {
    ...state,
    loadAfter: () =>
      run(async (window) => appendPage(window, await read(windowEnd(window)))),
    loadBefore: () =>
      run(async (window) =>
        prependPage(
          window,
          await readRange(read, previousStart(window), window.start),
        ),
      ),
  };
}

type Anchor = { at: string; offset: number };

/** The first row in sight, and how far below the top of the view it sits. */
function anchorOf(view: HTMLElement): Anchor | null {
  for (const row of view.querySelectorAll<HTMLElement>("[data-at]")) {
    if (row.offsetTop + row.offsetHeight > view.scrollTop) {
      return {
        at: row.dataset.at ?? "",
        offset: row.offsetTop - view.scrollTop,
      };
    }
  }
  return null;
}

/**
 * Keeps the row in sight where it was while lines join or leave the window:
 * `hold()` before a load, then the view is put back once the rows changed.
 */
export function useScrollAnchor(
  view: RefObject<HTMLElement | null>,
  window: DiffWindow | null,
) {
  const anchor = useRef<Anchor | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs when the rows changed
  useLayoutEffect(() => {
    const held = anchor.current;
    const element = view.current;
    anchor.current = null;
    if (held === null || element === null) return;
    const row = element.querySelector<HTMLElement>(`[data-at="${held.at}"]`);
    if (row !== null) element.scrollTop = row.offsetTop - held.offset;
  }, [window]);
  return () => {
    if (view.current !== null) anchor.current = anchorOf(view.current);
  };
}
