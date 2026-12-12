import { translate } from "../i18n/i18n.ts";
import { workspaceLocale } from "../i18n/workspace-locale.ts";
import type { Verdict } from "../permissions/authorize.ts";
import type { ExecuteDeps, Job } from "../runs/execute.ts";
import { type DangerCall, doubtOf } from "./danger.ts";
import { enteredRun } from "./entered.ts";

export type Gated = {
  verdict: Verdict;
  refusal?: string | undefined;
  guard?: string | undefined;
};

/**
 * A dangerous action the rules allow (a command, a write, a server's tool
 * that changes things, a delegation, the Mac's screen) is read by the hidden
 * guard once outside text has reached the run: that text is how an injection
 * gets in (D-227). A run only humans spoke in is not read: no extra call.
 *
 * On a doubt, a human who is there decides, seeing the guard's reason; when
 * nobody can answer (workflow, heartbeat, another agent) the action is refused.
 */
export async function gateDanger(
  deps: ExecuteDeps,
  job: Job,
  call: DangerCall & { verdict: Verdict; risky: boolean },
): Promise<Gated> {
  if (!call.risky || call.verdict !== "allow") return { verdict: call.verdict };
  const entered = enteredRun(deps.db, job);
  if (entered.outside.length === 0) return { verdict: call.verdict };
  const locale = workspaceLocale(deps.db, job.workspaceId);
  const doubt = await doubtOf(deps, job, entered, call, locale);
  if (doubt === undefined) return { verdict: call.verdict };
  if (!entered.noHuman) return { verdict: "ask", guard: doubt };
  deps.notices?.guardBlocked(job, doubt);
  return {
    verdict: "deny",
    guard: doubt,
    refusal: translate(locale, "runs:model.guard.refused", { reason: doubt }),
  };
}
