import type { InstallStep } from "@chagent/shared";

export type SshForm = {
  name: string;
  host: string;
  port: string;
  username: string;
  workspaceId: string;
  keyRef: string;
};

export type SshField = keyof SshForm;

export const emptySshForm: SshForm = {
  name: "",
  host: "",
  port: "22",
  username: "",
  workspaceId: "",
  keyRef: "",
};

const usernamePattern = /^[a-z_][a-z0-9_-]{0,31}$/;
const keyRefPattern = /^\{\{vault:[a-z0-9][a-z0-9_-]{0,63}\}\}$/;

/** The fields the server would refuse, so the form can say so before sending. */
export function sshFormIssues(form: SshForm): SshField[] {
  const issues: SshField[] = [];
  const name = form.name.trim();
  if (name.length < 1 || name.length > 100) issues.push("name");
  const host = form.host.trim();
  if (host.length < 1 || host.length > 253) issues.push("host");
  const port = Number(form.port);
  if (!/^\d+$/.test(form.port) || port < 1 || port > 65_535) {
    issues.push("port");
  }
  if (!usernamePattern.test(form.username)) issues.push("username");
  if (form.workspaceId === "") issues.push("workspaceId");
  if (!keyRefPattern.test(form.keyRef.trim())) issues.push("keyRef");
  return issues;
}

export const installStepKeys = [
  "system",
  "linger",
  "docker",
  "node",
  "upload",
  "service",
] as const satisfies readonly InstallStep["key"][];

export type InstallStepKey = (typeof installStepKeys)[number];
export type InstallStepState = "pending" | "done" | "failed";

/** What the dialog knows of the installation: under way, its report, or no answer. */
export type InstallOutcome =
  | { status: "pending" }
  | { status: "report"; steps: InstallStep[] }
  | { status: "error" };

/** The state shown for each of the six steps; the route answers only at the end. */
export function installStepStates(
  outcome: InstallOutcome,
): { key: InstallStepKey; state: InstallStepState }[] {
  const steps = outcome.status === "report" ? outcome.steps : [];
  return installStepKeys.map((key) => {
    const state = steps.find((step) => step.key === key)?.state;
    return {
      key,
      state: state === "done" || state === "failed" ? state : "pending",
    };
  });
}

/** The step the installation stopped at, with the server's detail. */
export function failedInstallStep(steps: InstallStep[]): InstallStep | null {
  return steps.find((step) => step.state === "failed") ?? null;
}

/** The command the human must run on the server, such as `sudo loginctl enable-linger teo`. */
export function sudoCommand(detail: string): string | null {
  return /(?:^|\s)(sudo \S[^\n]*)/.exec(detail)?.[1]?.trim() ?? null;
}
