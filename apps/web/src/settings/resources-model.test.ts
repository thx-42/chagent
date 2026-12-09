import type { Project } from "@chagent/shared";
import { describe, expect, it } from "vitest";
import {
  gigabytes,
  percent,
  sumResources,
  workspaceResources,
} from "./resources-model.ts";

const gib = 1024 ** 3;

function project(state: Project["state"], cpus: number, memory: number) {
  return { state, cpus, memoryBytes: memory * gib, diskBytes: 10 * gib };
}

describe("workspaceResources", () => {
  it("counts only the projects that are running or starting", () => {
    const projects = [
      project("running", 2, 4),
      project("starting", 4, 8),
      project("stopped", 8, 16),
      project("archived", 2, 4),
      project("error", 2, 4),
    ] as Project[];
    const { on, all } = workspaceResources(projects);
    expect(on).toEqual({
      projects: 2,
      cpus: 6,
      memoryBytes: 12 * gib,
      diskBytes: 20 * gib,
    });
    expect(all.projects).toBe(5);
    expect(all.cpus).toBe(18);
  });

  it("sums nothing to zero", () => {
    expect(sumResources([]).cpus).toBe(0);
  });
});

describe("percent", () => {
  it("clamps and survives an empty whole", () => {
    expect(percent(3, 8)).toBe(37.5);
    expect(percent(9, 8)).toBe(100);
    expect(percent(1, 0)).toBe(0);
  });
});

describe("gigabytes", () => {
  it("keeps one decimal at most, in the locale's format", () => {
    expect(gigabytes(1.25 * gib, "fr")).toBe("1,3");
    expect(gigabytes(1.2 * gib, "en")).toBe("1.2");
    expect(gigabytes(16 * gib, "en")).toBe("16");
  });
});
