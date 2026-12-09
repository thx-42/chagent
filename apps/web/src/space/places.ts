import type { Workspace } from "@felis/shared";
import { useMe } from "../onboarding/queries.ts";
import { useSpace } from "./queries.ts";

/** Everywhere one can be: the workspaces, and one's own space. */
export function usePlaces(): Workspace[] {
  const workspaces = useMe().data?.workspaces ?? [];
  const own = useSpace();
  return own === undefined ? workspaces : [...workspaces, own];
}
