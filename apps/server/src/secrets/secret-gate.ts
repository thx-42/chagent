import { isMcpToolName } from "@chagent/shared";
import { guardSecret } from "../guard/guard.ts";
import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import type { Verdict } from "../permissions/authorize.ts";
import type { ExecuteDeps, Job } from "../runs/execute.ts";
import { agentSecretIn } from "./agent-secrets.ts";
import { secretNamesIn } from "./secret-refs.ts";

type Gated = {
  verdict: Verdict;
  refusal?: string | undefined;
  guard?: string | undefined;
};

/**
 * A call that names logins as `{{vault:name}}` (D-096). Fixed rules first:
 * only a browser or MCP tool may carry one, and only a login kept for the
 * agents; then the hidden guard reads where the request comes from, why and
 * how. A block is final and told to the human; otherwise authorize()'s
 * verdict stands.
 */
export async function gateSecrets(
  deps: ExecuteDeps,
  job: Job,
  call: { toolName: string; input: unknown; verdict: Verdict },
): Promise<Gated> {
  const names = secretNamesIn(call.input);
  if (names.length === 0 || call.verdict === "deny") {
    return { verdict: call.verdict };
  }
  const locale = workspaceLocale(deps.db, job.workspaceId);
  const deny = (refusal: string, guard?: string): Gated => ({
    verdict: "deny",
    refusal,
    ...(guard !== undefined && { guard }),
  });
  if (!isMcpToolName(call.toolName)) {
    return deny(translate(locale, "runs:model.guard.onlyTools"));
  }
  const rows = names.map((name) =>
    agentSecretIn(deps.db, job.workspaceId, name),
  );
  const unknown = names.filter((_, index) => rows[index] === undefined);
  if (unknown.length > 0) {
    return deny(
      translate(locale, "runs:model.guard.unknown", {
        names: unknown.join(", "),
      }),
    );
  }
  const secrets = rows.flatMap((row) =>
    row
      ? [{ name: row.name, description: row.description, sites: row.sites }]
      : [],
  );
  const checked = await guardSecret(
    deps,
    job,
    { toolName: call.toolName, input: call.input, secrets },
    locale,
  );
  if (!checked) return { verdict: call.verdict };
  deps.notices?.guardBlocked(job, checked.blocked);
  return deny(
    translate(locale, "runs:model.guard.refused", { reason: checked.blocked }),
    checked.blocked,
  );
}
