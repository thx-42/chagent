import type { Run } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { BrandLogo } from "../models/brand-logo.tsx";
import { Button } from "../ui/button.tsx";

/** A spent subscription quota, as the server words it; its brand's logo. */
export function quotaBrand(error: string | null): "openai" | "claude" | null {
  if (error?.startsWith("Quota ChatGPT atteint")) return "openai";
  if (error?.startsWith("Quota Claude atteint")) return "claude";
  return null;
}

function interruption(run: Run): string {
  if (run.status === "cancelled") return "Réponse arrêtée.";
  if (run.status === "interrupted") {
    return "Réponse interrompue par un redémarrage.";
  }
  return run.error ?? "La réponse a échoué.";
}

/** Says why an answer stopped, and offers another turn when it is the latest. */
export function RunNotice({
  run,
  retryable,
  onRetry,
  agentId,
}: {
  run: Run;
  retryable: boolean;
  onRetry: (runId: string) => Promise<void>;
  /** Links a spent quota to the agent's model tab. */
  agentId?: string | undefined;
}) {
  if (["running", "waiting", "done"].includes(run.status)) return null;
  const quota = run.status === "error" ? quotaBrand(run.error) : null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 border-l-2 border-warn bg-bg px-2 py-1 text-sm">
      {quota === null ? null : <BrandLogo brand={quota} />}
      <span>{interruption(run)}</span>
      {quota !== null && agentId !== undefined ? (
        <Link
          to="/agents/$agentId"
          params={{ agentId }}
          search={{ onglet: "modele" }}
          className="text-xs font-semibold text-accent underline"
        >
          Changer de modèle
        </Link>
      ) : null}
      {retryable ? (
        <Button
          variant="ghost"
          className="min-h-0 px-1 py-0 text-xs underline"
          onClick={() => void onRetry(run.id)}
        >
          Relancer un tour
        </Button>
      ) : null}
    </div>
  );
}
