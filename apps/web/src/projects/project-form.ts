import {
  type CreateProject,
  createProjectSchema,
  type Machine,
  type Project,
  type ProjectState,
  projectSizes,
  type UpdateProject,
  updateProjectSchema,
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

export type SettingsDraft = {
  name: string;
  size: Project["size"];
  idleMinutes: 15 | 60 | 240 | null;
  localNetwork: boolean;
  variables: Record<string, string>;
  /** The Git key, a `{{vault:name}}` reference; "" when there is none. */
  credential: string;
  /** The command « Lancer » runs; "" to detect it. */
  runCommand: string;
  /** The command « Problèmes » runs; "" to detect it. */
  checkCommand: string;
};

/** The settings form of a project, as it is now. */
export function settingsDraftOf(project: Project): SettingsDraft {
  return {
    name: project.name,
    size: project.size,
    idleMinutes: idleChoices.find((c) => c === project.idleMinutes) ?? null,
    localNetwork: project.localNetwork,
    variables: { ...project.variables },
    credential: project.source.credential ?? "",
    runCommand: project.runCommand ?? "",
    checkCommand: project.checkCommand ?? "",
  };
}

function sameVariables(
  left: Record<string, string>,
  right: Record<string, string>,
): boolean {
  const keys = Object.keys(left);
  return (
    keys.length === Object.keys(right).length &&
    keys.every((key) => left[key] === right[key])
  );
}

/**
 * The PATCH body: only what differs from the project. Undefined when nothing
 * changed or when the result is not valid.
 */
export function updateBody(
  project: Project,
  draft: SettingsDraft,
): UpdateProject | undefined {
  const patch: Record<string, unknown> = {};
  if (draft.name !== project.name) patch.name = draft.name;
  if (draft.size !== project.size) patch.size = draft.size;
  if (draft.idleMinutes !== project.idleMinutes) {
    patch.idleMinutes = draft.idleMinutes;
  }
  if (draft.localNetwork !== project.localNetwork) {
    patch.localNetwork = draft.localNetwork;
  }
  if (!sameVariables(draft.variables, project.variables)) {
    patch.variables = draft.variables;
  }
  const credential = draft.credential.trim();
  if (credential !== (project.source.credential ?? "")) {
    patch.credential = credential === "" ? null : credential;
  }
  for (const key of ["runCommand", "checkCommand"] as const) {
    const command = draft[key].trim();
    if (command !== (project[key] ?? "")) {
      patch[key] = command === "" ? null : command;
    }
  }
  const parsed = updateProjectSchema.safeParse(patch);
  return parsed.success ? parsed.data : undefined;
}

export type CardAction = "settings" | "archive" | "restore" | "delete";

/** The entries of a card's menu: an archived project can only come back or go. */
export function cardActions(state: Project["state"]): CardAction[] {
  return state === "archived"
    ? ["restore", "delete"]
    : ["settings", "archive", "delete"];
}

/** Deleting asks for the exact name of the project. */
export const deleteConfirmed = (project: Project, typed: string): boolean =>
  typed === project.name;
