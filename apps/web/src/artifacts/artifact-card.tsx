import {
  type ArtifactShown,
  artifactShownSchema,
  type ToolCall,
} from "@chagent/shared";
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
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
    <span className="relative size-11 flex-none overflow-hidden rounded-sm bg-sunken">
      <span className="absolute inset-0 bg-accent [mask:var(--dither-25)_0_0/8px_8px]" />
      <span className="absolute inset-2.5 rounded-[2px] border-2 border-ink bg-surface" />
    </span>
  );
}

/**
 * A call that made or changed an artifact, as a card. Published while the
 * conversation is open, it opens beside it, and every view of it reloads.
 */
export function ArtifactCallCard({ call }: { call: ToolCall }) {
  const { t } = useTranslation("artifacts");
  const open = useOpenArtifact();
  const changed = useArtifactChanged();
  const shown = shownBy(call);
  const seenRunning = useRef(call.status !== "done");
  const id = shown?.artifactId;
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per publication, not per render.
  useEffect(() => {
    if (id === undefined || !seenRunning.current) return;
    seenRunning.current = false;
    void changed();
    open(id);
  }, [id]);
  if (!shown) return <ToolLine call={call} />;
  const label = call.toolName === "create_artifact" ? "created" : "edited";
  return (
    <div className="mt-1 grid max-w-md grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-sm border border-line bg-surface px-3 py-2">
      <ArtifactMark />
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold">{shown.title}</p>
        <p className="text-xs text-muted">
          {t(`card.${label}`, {
            kind: t(`kind.${shown.kind}`),
            version: shown.version,
          })}
        </p>
      </div>
      <Button variant="secondary" onClick={() => open(shown.artifactId)}>
        {t("card.open")}
      </Button>
    </div>
  );
}
