import { useParams } from "@tanstack/react-router";
import { useSidebar } from "../app-views/queries.ts";
import { AgentSelect } from "./agent-select.tsx";
import type { Pickable } from "./pickable.ts";

type Props = {
  label: string;
  /** The chosen handle; empty when nobody is. */
  value: string;
  /** The handles that may be chosen. */
  handles: readonly string[];
  kind: "agent" | "human";
  placeholder: string;
  onChange: (handle: string) => void;
};

/** Picks someone by handle, as workflows name them, with their face. */
export function HandleSelect({ value, handles, kind, ...rest }: Props) {
  const { workspaceId } = useParams({ strict: false });
  const members = useSidebar(workspaceId ?? "").data?.members ?? [];
  // A handle that is no longer listed stays shown: nothing changes unseen.
  const wanted = new Set(handles);
  if (value !== "") wanted.add(value);
  const options = [...wanted].map((handle): Pickable => {
    const found = members.find((member) => member.handle === handle);
    const known = found ?? { handle, kind, displayName: handle };
    return { ...known, id: handle };
  });
  return <AgentSelect {...rest} value={value} options={options} clearable />;
}
