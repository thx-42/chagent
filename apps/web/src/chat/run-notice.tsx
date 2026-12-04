import type { Run } from "@chagent/shared";
import { Button } from "../ui/button.tsx";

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
}: {
  run: Run;
  retryable: boolean;
  onRetry: (runId: string) => Promise<void>;
}) {
  if (["running", "waiting", "done"].includes(run.status)) return null;
  return (
    <div className="mt-1 flex flex-wrap items-center gap-2 border-l-2 border-warn bg-bg px-2 py-1 text-sm">
      <span>{interruption(run)}</span>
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
