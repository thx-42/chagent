import type { ToolCall } from "@chagent/shared";

const marks: Record<
  ToolCall["status"],
  { sign: string; tone: string; label: string }
> = {
  pending: { sign: "?", tone: "text-warn", label: "attend ton accord" },
  running: { sign: "…", tone: "text-muted", label: "en cours" },
  done: { sign: "✓", tone: "text-ok", label: "fait" },
  error: { sign: "✗", tone: "text-danger", label: "en échec" },
  denied: { sign: "⊘", tone: "text-muted", label: "refusé" },
};

export function toolSummary(call: Pick<ToolCall, "toolName" | "summary">) {
  if (call.toolName === "bash") return `$ ${call.summary}`;
  const verb = call.toolName === "read_file" ? "lit" : "écrit";
  return `${verb} ${call.summary}`;
}

function duration(call: ToolCall): string | undefined {
  if (call.endedAt === null) return undefined;
  const ms = Date.parse(call.endedAt) - Date.parse(call.startedAt);
  return Number.isFinite(ms)
    ? `${(ms / 1000).toFixed(1).replace(".", ",")} s`
    : undefined;
}

/** One action of the agent on its computer, unfolded to see its output. */
export function ToolLine({ call }: { call: ToolCall }) {
  const mark = marks[call.status];
  const took = duration(call);
  return (
    <details className="ml-11 rounded-sm border border-line bg-surface">
      <summary className="flex cursor-pointer items-center gap-2 px-3 py-2">
        <span className={mark.tone} role="img" aria-label={mark.label}>
          {mark.sign}
        </span>
        <code className="min-w-0 flex-1 truncate font-mono text-xs">
          {toolSummary(call)}
        </code>
        {call.exitCode !== null && call.exitCode !== 0 ? (
          <span className="font-mono text-xs text-danger">
            code {call.exitCode}
          </span>
        ) : null}
        {took === undefined ? null : (
          <span className="text-xs text-muted">{took}</span>
        )}
      </summary>
      <pre className="max-h-80 overflow-auto bg-sunken px-3 py-2 font-mono text-xs whitespace-pre-wrap">
        {call.output ?? mark.label}
      </pre>
    </details>
  );
}
