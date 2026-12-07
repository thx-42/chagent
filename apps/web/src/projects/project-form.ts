import {
  type CreateProject,
  createProjectSchema,
  type Machine,
  type Project,
  type ProjectState,
  projectSizes,
} from "@chagent/shared";

export type ProjectFilter = "all" | "running" | "archived";
export const projectFilters = ["all", "running", "archived"] as const;

const running: readonly ProjectState[] = ["running", "starting"];

/** The projects a filter keeps: « running » also covers the ones starting. */
export function filterProjects(
  projects: readonly Project[],
  filter: ProjectFilter,
): Project[] {
  return projects.filter((project) => {
    if (filter === "running") return running.includes(project.state);
    if (filter === "archived") return project.state === "archived";
    return true;
  });
}

export type ProjectDraft = {
  name: string;
  source: "empty" | "clone";
  url: string;
  credential: string;
  machineId: string;
  size: "small" | "medium" | "large";
  idleMinutes: 15 | 60 | 240 | null;
};

export const idleChoices = [15, 60, 240, null] as const;
export const sizeChoices = ["small", "medium", "large"] as const;

/** The machine offered when none is listed: this server. */
export const localMachineId = "local";

/** The request body for a draft, or undefined while the draft is invalid. */
export function projectBody(draft: ProjectDraft): CreateProject | undefined {
  const source =
    draft.source === "empty"
      ? { kind: "empty" }
      : {
          kind: "clone",
          url: draft.url.trim(),
          ...(draft.credential.trim() === ""
            ? {}
            : { credential: draft.credential.trim() }),
        };
  const parsed = createProjectSchema.safeParse({
    name: draft.name,
    machineId: draft.machineId,
    source,
    size: draft.size,
    idleMinutes: draft.idleMinutes,
  });
  return parsed.success ? parsed.data : undefined;
}

const gibibyte = 1024 ** 3;

/** CPU, memory and disk of a size, in gibibytes. */
export function sizeFigures(size: keyof typeof projectSizes) {
  const resources = projectSizes[size];
  return {
    cpus: resources.cpus,
    memory: resources.memoryBytes / gibibyte,
    disk: resources.diskBytes / gibibyte,
  };
}

/** Machines to offer: the listed ones, or this server alone. */
export function machineChoices(
  machines: readonly Machine[],
): { id: string; kind: Machine["kind"]; name: string; online: boolean }[] {
  if (machines.length === 0) {
    return [{ id: localMachineId, kind: "local", name: "", online: true }];
  }
  return machines.map((machine) => ({
    id: machine.id,
    kind: machine.kind,
    name: machine.name,
    online: machine.state === "online",
  }));
}
