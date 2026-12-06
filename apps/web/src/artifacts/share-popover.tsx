import {
  type ArtifactSummary,
  type ArtifactVisibility,
  artifactVisibilities,
} from "@chagent/shared";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";
import { useChangeArtifact } from "./queries.ts";

/** The address anyone with the link opens. */
export function publicLink(slug: string): string {
  return `${window.location.origin}/a/${slug}`;
}

/** Who may open the artifact: only a human chooses (D-121). */
export function SharePopover({
  artifact,
  onClose,
}: {
  artifact: ArtifactSummary;
  onClose: () => void;
}) {
  const { t } = useTranslation("artifacts");
  const change = useChangeArtifact(artifact.id);
  const [copied, setCopied] = useState(false);
  const link = publicLink(artifact.slug);
  // Shown at once; the server's answer, or its refusal, has the last word.
  const [current, setCurrent] = useState(artifact.visibility);
  useEffect(() => setCurrent(artifact.visibility), [artifact.visibility]);
  const choose = (visibility: ArtifactVisibility) => {
    setCurrent(visibility);
    change.mutate(
      { visibility },
      { onError: () => setCurrent(artifact.visibility) },
    );
  };
  return (
    <div
      role="dialog"
      aria-label={t("share.title")}
      onKeyDown={(event) => event.key === "Escape" && onClose()}
      className="absolute top-24 right-3 z-30 grid w-[min(92vw,340px)] gap-2 rounded-sm border border-ink bg-surface p-3 text-sm shadow-soft"
    >
      <b>{t("share.title")}</b>
      {artifactVisibilities.map((visibility) => (
        <label
          key={visibility}
          className={cn(
            "grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] gap-2 rounded-sm border p-2",
            current === visibility
              ? "border-accent bg-accent-soft"
              : "border-line",
          )}
        >
          <input
            type="radio"
            name="visibility"
            className="mt-1 accent-[var(--accent)]"
            checked={current === visibility}
            disabled={change.isPending}
            onChange={() => choose(visibility)}
          />
          <span>
            <b>{t(`share.${visibility}`)}</b>
            <br />
            <small className="text-xs text-muted">
              {t(`share.${visibility}Hint`)}
            </small>
          </span>
        </label>
      ))}
      {current === "private" ? null : (
        <div className="flex gap-2">
          <input
            readOnly
            value={link}
            aria-label={t("share.public")}
            onFocus={(event) => event.currentTarget.select()}
            className="min-w-0 flex-1 rounded-sm border border-line bg-sunken px-2 font-mono text-xs"
          />
          <Button
            variant="secondary"
            onClick={() =>
              void navigator.clipboard
                .writeText(link)
                .then(() => setCopied(true))
            }
          >
            {copied ? t("share.copied") : t("share.copy")}
          </Button>
        </div>
      )}
      <small className="text-xs text-muted">{t("share.data")}</small>
      {change.error ? (
        <small className="text-xs text-danger">{change.error.message}</small>
      ) : null}
    </div>
  );
}
