import type { SensorView } from "@chagent/shared";
import { useParams } from "@tanstack/react-router";
import { useSensors } from "../settings/sensors-queries.ts";

/** The workspace's sensors, for the workflow screens: names instead of ids. */
export function useWorkspaceSensors(): readonly SensorView[] {
  const { workspaceId } = useParams({ strict: false });
  return useSensors(workspaceId ?? "").data?.sensors ?? [];
}

/** The sensors a field may pick, the current one kept even if it is gone. */
export function sensorChoices(
  sensors: readonly SensorView[],
  kind: SensorView["kind"] | readonly SensorView["kind"][],
  current: string,
  choose: string,
) {
  const matching = sensors
    .filter((sensor) => [kind].flat().includes(sensor.kind))
    .map((sensor) => ({ value: sensor.id, label: sensor.name }));
  if (matching.some((entry) => entry.value === current)) return matching;
  return [{ value: current, label: current || choose }, ...matching];
}
