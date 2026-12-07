import {
  type ArtifactShown,
  artifactShownSchema,
  type ToolCall,
} from "@chagent/shared";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { ToolLine } from "../chat/tool-line.tsx";
import { Button } from "../ui/button.tsx";
import { useArtifactChanged } from "./queries.ts";

/** The artifact a finished call published, if it did. */
export function shownBy(call: ToolCall): ArtifactShown | undefined {
  if (call.status !== "done" || call.output === null) return undefined;
  try {
    const shown = artifactShownSchema.safeParse(JSON.parse(call.output));
    return shown.success ? shown.data : undefined;
  } catch {
    // An older or failed call shows as an ordinary line instead.
    return undefined;
  }
}

/** Opens an artifact beside the conversation (`?artifact=`). */
export function useOpenArtifact() {
  const navigate = useNavigate();
  return (artifactId: string) =>
    void navigate({
      to: ".",
      search: (previous: Record<string, unknown>) => ({
        ...previous,
        artifact: artifactId,
      }),
    });
}

/** A small dithered page, the mark of an artifact. */
export function ArtifactMark() {
  return (
    <span className="relative size-9 flex-none overflow-hidden rounded-md border border-line bg-bg">
      <span className="fade fade-down o-40 [--fade:var(--accent)]" />
      <span className="absolute inset-2.5 rounded-xs border border-line-2 bg-surface" />
    </span>
  );
}

/** When this page was opened: a call started later was made under its eyes. */
const pageOpenedAt = Date.now();
/** Calls whose artifact was already opened by itself: never twice. */
const opened = new Set<string>();

/**
 * A call that made or changed an artifact, as a card. Published while the
 * page is open, it opens beside the conversation, and every view reloads.
 */
export function ArtifactCallCard({ call }: { call: ToolCall }) {
  const { t } = useTranslation("artifacts");
  const open = useOpenArtifact();
  const changed = useArtifactChanged();
  const shown = shownBy(call);
  const id = shown?.artifactId;
  const fresh = Date.parse(call.startedAt) >= pageOpenedAt;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per publication, not per render.
  useEffect(() => {
    if (id === undefined || !fresh || opened.has(call.id)) return;
    opened.add(call.id);
    void changed();
    open(id);
  }, [id]);
  if (!shown) return <ToolLine call={call} />;
  const label = call.toolName === "create_artifact" ? "created" : "edited";
  return (
    <div className="card mt-2 grid max-w-md grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-3 py-2.5">
      <ArtifactMark />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{shown.title}</p>
        <p className="t3 text-xs">
          {t(`card.${label}`, {
            kind: t(`kind.${shown.kind}`),
            version: shown.version,
          })}
        </p>
      </div>
      <Button
        variant="secondary"
        size="sm"
        onClick={() => open(shown.artifactId)}
      >
        {t("card.open")}
      </Button>
    </div>
  );
}
