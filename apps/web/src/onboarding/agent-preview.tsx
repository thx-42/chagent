import type { CreateAgent } from "@chagent/shared";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { Badge } from "../ui/badge.tsx";
import { previewFile } from "./agent-draft.ts";

/** Live profile card and .md file preview shown beside the questions. */
export function AgentPreview({ agent }: { agent: CreateAgent }) {
  return (
    <section
      aria-label="Aperçu en direct"
      className="flex flex-col gap-3 border-t border-line pt-4"
    >
      <p className="font-mono text-xs uppercase tracking-wide text-muted">
        Aperçu en direct
      </p>
      <article className="flex flex-col items-center gap-2 rounded-md border border-line bg-sunken p-4 text-center">
        <CatAvatar
          seed={agent.handle || "agent"}
          kind="agent"
          appearance={agent.appearance}
          size={72}
        />
        <h3 className="text-lg font-semibold">{agent.name || "Ton agent"}</h3>
        <p className="text-sm text-muted">@{agent.handle || "identifiant"}</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Badge variant="agent">Agent</Badge>
          {agent.provider === "" ? null : <Badge>{agent.provider}</Badge>}
          {agent.model === "" ? null : <Badge>{agent.model}</Badge>}
        </div>
        <p className="text-sm">{agent.description}</p>
      </article>
      <div>
        <h3 className="font-mono text-xs uppercase tracking-wide text-muted">
          {agent.handle || "agent"}.md
        </h3>
        <pre className="mt-2 max-h-72 overflow-auto rounded-md border border-line bg-sunken p-3 font-mono text-xs">
          <code>{previewFile(agent)}</code>
        </pre>
      </div>
    </section>
  );
}
