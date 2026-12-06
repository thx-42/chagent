import { artifactBegunSchema, type ToolCall } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { ToolLine } from "../chat/tool-line.tsx";
import { cn } from "../lib/cn.ts";
import { ArtifactMark } from "./artifact-card.tsx";

function begunBy(call: ToolCall) {
  if (call.status !== "done" || call.output === null) return undefined;
  try {
    const begun = artifactBegunSchema.safeParse(JSON.parse(call.output));
    return begun.success ? begun.data : undefined;
  } catch {
    // A refused call shows as an ordinary line.
    return undefined;
  }
}

/**
 * The agent says it enters creation mode (D-125): what it makes, and its
 * plan, while the page is being written.
 */
export function ArtifactBeginCard({
  call,
  working,
}: {
  call: ToolCall;
  working: boolean;
}) {
  const { t } = useTranslation("artifacts");
  const begun = begunBy(call);
  if (!begun) return <ToolLine call={call} />;
  return (
    <section
      aria-label={t("begin.label")}
      className="mt-1 grid max-w-md grid-cols-[minmax(0,1fr)] gap-2 rounded-sm border border-accent bg-accent-soft px-3 py-2"
    >
      <div className="flex items-center gap-3">
        <ArtifactMark />
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wide text-accent uppercase">
            {t("begin.label")}
          </p>
          <p className="truncate text-sm font-semibold">
            {begun.title} · {t(`kind.${begun.kind}`)}
          </p>
        </div>
      </div>
      <p className="text-sm whitespace-pre-line">{begun.plan}</p>
      <p className={cn("text-xs text-muted", working && "animate-pulse")}>
        {working ? t("begin.working") : t("begin.done")}
      </p>
    </section>
  );
}
