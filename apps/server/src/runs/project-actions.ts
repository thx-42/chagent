import type { AgentHeader, Locale, ProjectToolName } from "@chagent/shared";
import { AppError } from "../errors.ts";
import { translate } from "../i18n/i18n.ts";
import { authorize, type Verdict } from "../permissions/authorize.ts";
import { type AgentProject, agentProjects } from "../projects/agent-rights.ts";
import { codeEnabled } from "../projects/code-feature.ts";
import { touchProject } from "../projects/project-life.ts";
import { sessionOfThread } from "../projects/project-sessions.ts";
import type { ExecuteDeps, Job } from "./execute.ts";
import { projectToolActions, summarizeProjectCall } from "./project-inputs.ts";
import { runProjectTool } from "./project-tools.ts";
import type { ToolOutcome } from "./tool-outcome.ts";

export type { ProjectAgents } from "../projects/project-agents.ts";

/**
 * Whether the agent is offered the tool that proposes a project: projects can
 * run here, and this workspace uses the code mode (D-184). Else a workspace
 * with no code in it never hears of projects.
 */
export function codeToolsOn(deps: ExecuteDeps, job: Job): boolean {
  return deps.projects !== undefined && codeEnabled(deps.db, job.workspaceId);
}

/** The projects an agent works in during this run; none without a spawner. */
export function projectsOfRun(deps: ExecuteDeps, job: Job): AgentProject[] {
  if (!deps.projects) return [];
  return agentProjects(deps.db, job.workspaceId, job.agentMemberId);
}

function projectNamed(deps: ExecuteDeps, job: Job, name: string) {
  return projectsOfRun(deps, job).find((entry) => entry.project.name === name);
}

/**
 * What the session of the run lets the agent do without asking, if it is one at
 * work, and only in the project it is about: another project it reaches keeps
 * the agent's own access (D-176).
 */
function modeOf(deps: ExecuteDeps, job: Job, projectId: string | undefined) {
  const session = sessionOfThread(deps.db, job.threadId);
  if (session?.state !== "active" || session.projectId !== projectId) {
    return undefined;
  }
  return session.mode;
}

/** What the call is, and authorize()'s verdict on the agent's right there. */
export function planProjectCall(
  deps: ExecuteDeps,
  job: Job,
  input: {
    header: AgentHeader;
    call: { toolName: ProjectToolName; input: unknown };
    planning: boolean;
  },
): { summary: string; verdict: Verdict } | undefined {
  const { toolName } = input.call;
  const described = summarizeProjectCall(toolName, input.call.input);
  if (!described) return undefined;
  const found = projectNamed(deps, job, described.project);
  const verdict = authorize({
    actorMemberId: job.agentMemberId,
    targetMemberId: job.agentMemberId,
    action: projectToolActions[toolName],
    powers: input.header,
    planning: input.planning,
    projectRight: found?.right ?? "none",
    mode: modeOf(deps, job, found?.project.id),
  });
  return { summary: described.summary, verdict };
}

/** Runs an allowed call in a running project the agent still has. */
export async function performProjectCall(
  deps: ExecuteDeps,
  job: Job,
  call: { toolName: ProjectToolName; input: unknown },
  locale: Locale,
): Promise<ToolOutcome> {
  const name = summarizeProjectCall(call.toolName, call.input)?.project ?? "";
  const found = projectNamed(deps, job, name);
  if (!deps.projects || !found) {
    throw new AppError("PROJECT_UNKNOWN", "runs:errors.projectUnknown", {
      params: { name },
    });
  }
  // The right may have changed while a human was asked: checked again here.
  const needsEdit = projectToolActions[call.toolName] !== "project.read";
  if (needsEdit && found.right !== "edit") {
    throw new AppError("PROJECT_RIGHT_LOST", "runs:errors.projectRightLost", {
      params: { name },
    });
  }
  if (found.project.state !== "running") {
    throw new AppError("PROJECT_NOT_RUNNING", "runs:errors.projectOff", {
      params: { name },
    });
  }
  touchProject(deps.db, found.project.id);
  return runProjectTool(
    {
      db: deps.db,
      job,
      projects: deps.projects,
      target: found.project,
      locale,
    },
    call,
  );
}

/** What the agent is told of its projects, at the end of its instructions. */
export function projectsNote(projects: AgentProject[], locale: Locale): string {
  if (projects.length === 0) return "";
  const lines = projects.map(({ project, right }) =>
    translate(locale, "runs:prompt.projectLine", {
      name: project.name,
      right: translate(
        locale,
        right === "edit" ? "runs:prompt.rightEdit" : "runs:prompt.rightRead",
      ),
      state: translate(
        locale,
        project.state === "running"
          ? "runs:prompt.running"
          : "runs:prompt.stopped",
      ),
      command: project.runCommand ?? translate(locale, "runs:prompt.noCommand"),
    }),
  );
  return [translate(locale, "runs:prompt.projects"), ...lines].join("\n");
}
