import type { Machine } from "@chagent/shared";

export function machineName(
  machines: readonly Machine[],
  id: string,
  local: string,
): string {
  const machine = machines.find((entry) => entry.id === id);
  return machine === undefined || machine.kind === "local"
    ? local
    : machine.name;
}
