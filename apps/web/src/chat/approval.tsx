import type { ToolCall, ToolDecision } from "@chagent/shared";
import { useState } from "react";
import { Button } from "../ui/button.tsx";
import { toolSummary } from "./tool-line.tsx";

const asks: Record<ToolCall["toolName"], string> = {
  bash: "demande à lancer une commande",
  read_file: "demande à lire un fichier",
  write_file: "demande à écrire un fichier",
};

/** A call waiting for a human, docked on the input that can say why not. */
export function Approval({
  call,
  agentName,
  onDecide,
}: {
  call: ToolCall;
  agentName: string;
  onDecide: (decision: ToolDecision["decision"]) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  async function decide(decision: ToolDecision["decision"]) {
    setBusy(true);
    try {
      await onDecide(decision);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      aria-label="Demande d’approbation"
      className="mb-1 grid gap-2 rounded-sm border border-l-4 border-line border-l-warn bg-bg p-3"
    >
      <p className="text-sm font-bold text-warn">
        {agentName} {asks[call.toolName]}
      </p>
      <pre className="max-h-32 overflow-auto rounded-sm bg-sunken px-3 py-2 font-mono text-xs whitespace-pre-wrap">
        {toolSummary(call)}
      </pre>
      <div className="flex flex-wrap gap-2">
        <Button disabled={busy} onClick={() => void decide("allow")}>
          Autoriser
        </Button>
        <Button
          variant="secondary"
          disabled={busy}
          onClick={() => void decide("always")}
        >
          Passer en accès complet
        </Button>
        <Button
          variant="secondary"
          className="text-danger"
          disabled={busy}
          onClick={() => void decide("deny")}
        >
          Refuser
        </Button>
      </div>
    </section>
  );
}
