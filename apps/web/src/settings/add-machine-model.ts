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
