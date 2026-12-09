import type { Project, WorkspaceLimitsView } from "@chagent/shared";

const gibibyte = 1024 ** 3;

/** What a set of projects takes: the figures of the resources tiles. */
export type ResourceTotals = {
  projects: number;
  cpus: number;
  memoryBytes: number;
  diskBytes: number;
};

const empty: ResourceTotals = {
  projects: 0,
  cpus: 0,
  memoryBytes: 0,
  diskBytes: 0,
};

/** A project that is on, or about to be, takes its resources. */
export function isOn(project: Pick<Project, "state">): boolean {
  return project.state === "running" || project.state === "starting";
}

/** The sum of the projects' resources. */
export function sumResources(
  projects: readonly Pick<Project, "cpus" | "memoryBytes" | "diskBytes">[],
): ResourceTotals {
  return projects.reduce<ResourceTotals>(
    (total, project) => ({
      projects: total.projects + 1,
      cpus: total.cpus + project.cpus,
      memoryBytes: total.memoryBytes + project.memoryBytes,
      diskBytes: total.diskBytes + project.diskBytes,
    }),
    empty,
  );
}

/** What the projects that are on take, against what all the projects hold. */
export function workspaceResources(projects: readonly Project[]): {
  on: ResourceTotals;
  all: ResourceTotals;
} {
  return {
    on: sumResources(projects.filter(isOn)),
    all: sumResources(projects),
  };
}

/** A share between 0 and 100, for a bar; 0 when there is nothing to share. */
export function percent(part: number, whole: number): number {
  if (!(whole > 0)) return 0;
  return Math.min(100, Math.max(0, (part / whole) * 100));
}

/** Gigabytes with one decimal at most, in the reader's number format: "1,2", "16". */
export function gigabytes(bytes: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    maximumFractionDigits: 1,
    minimumFractionDigits: 0,
  }).format(bytes / gibibyte);
}

/**
 * The tiles' figures: with limits, what is on (browsers included) against
 * them; without, against what all the projects hold.
 */
export function limitedTotals(
  totals: { on: ResourceTotals; all: ResourceTotals },
  view: WorkspaceLimitsView | undefined,
): { on: ResourceTotals; all: ResourceTotals } {
  if (view === undefined) return totals;
  const { limits, used } = view;
  return {
    on: { ...totals.on, cpus: used.cpus, memoryBytes: used.memoryBytes },
    all: {
      ...totals.all,
      cpus: limits.cpus ?? totals.all.cpus,
      memoryBytes: limits.memoryBytes ?? totals.all.memoryBytes,
    },
  };
}
