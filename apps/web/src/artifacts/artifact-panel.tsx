import { artifactFileSchema, z } from "@chagent/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { ButtonMenu } from "../app-views/menu.tsx";
import { currentLocale } from "../i18n/i18n.ts";
import { api } from "../lib/api.ts";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";
import {
  DeleteDialog,
  downloadFiles,
  RenameDialog,
} from "./artifact-dialogs.tsx";
import { ArtifactPreview } from "./artifact-preview.tsx";
import { ArtifactWindow } from "./artifact-window.tsx";
import { CodeView } from "./code-view.tsx";
import { ProblemsBar, usePageProblems } from "./problems-bar.tsx";
import {
  type ArtifactView,
  useArtifact,
  useRestoreArtifact,
} from "./queries.ts";
import { SharePopover } from "./share-popover.tsx";

type Dialog = "rename" | "delete" | null;

const iconButton =
  "inline-flex min-h-9 min-w-9 items-center justify-center rounded-sm text-md hover:bg-sunken";

function VersionSelect({
  view,
  onChoose,
}: {
  view: ArtifactView;
  onChoose: (version: number | undefined) => void;
}) {
  const { t } = useTranslation("artifacts");
  const date = new Intl.DateTimeFormat(currentLocale(), {
    dateStyle: "short",
    timeStyle: "short",
  });
  return (
    <select
      aria-label={t("panel.versionOf", { version: view.version, date: "" })}
      value={view.version}
      onChange={(event) => {
        const chosen = Number(event.target.value);
        onChoose(chosen === view.artifact.version ? undefined : chosen);
      }}
      className="min-h-9 rounded-sm border border-line bg-surface px-2 font-mono text-xs"
    >
      {view.versions.map((entry) => (
        <option key={entry.number} value={entry.number}>
          {t("panel.versionOf", {
            version: entry.number,
            date: date.format(entry.createdAt),
          })}
        </option>
      ))}
    </select>
  );
}

function Tabs({
  tab,
  onTab,
}: {
  tab: "preview" | "code";
  onTab: (tab: "preview" | "code") => void;
}) {
  const { t } = useTranslation("artifacts");
  return (
    <span className="inline-flex overflow-hidden rounded-sm border border-line">
      {(["preview", "code"] as const).map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={tab === name}
          onClick={() => onTab(name)}
          className={cn(
            "min-h-8 px-3 text-sm font-semibold",
            tab === name ? "bg-ink text-bg" : "bg-surface",
          )}
        >
          {t(`panel.${name}`)}
        </button>
      ))}
    </span>
  );
}

function OlderNote({ view }: { view: ArtifactView }) {
  const { t } = useTranslation("artifacts");
  const restore = useRestoreArtifact(view.artifact.id);
  if (view.version === view.artifact.version) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-line bg-accent-soft px-3 py-2 text-sm">
      <span className="mr-auto">
        {t("panel.olderNote", { version: view.version })}
      </span>
      <Button
        variant="secondary"
        disabled={restore.isPending}
        onClick={() => restore.mutate(view.version)}
      >
        {t("panel.restore")}
      </Button>
    </div>
  );
}

function Header(props: {
  view: ArtifactView;
  tab: "preview" | "code";
  onTab: (tab: "preview" | "code") => void;
  onVersion: (version: number | undefined) => void;
  onShare: () => void;
  onDialog: (dialog: Dialog) => void;
  full: boolean;
  onFull: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("artifacts");
  const { view } = props;
  const download = async () => {
    const { files } = await api(
      `/api/artifacts/${encodeURIComponent(view.artifact.id)}/files?version=${view.version}`,
      z.object({ files: z.array(artifactFileSchema) }),
    );
    downloadFiles(files);
  };
  return (
    <header className="grid gap-2 border-b border-line px-3 py-2">
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-md font-semibold">
          {view.artifact.title}
        </h2>
        <button
          type="button"
          title={t("panel.close")}
          aria-label={t("panel.close")}
          onClick={props.onClose}
          className={iconButton}
        >
          ×
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <VersionSelect view={view} onChoose={props.onVersion} />
        <Tabs tab={props.tab} onTab={props.onTab} />
        <Button onClick={props.onShare}>{t("panel.share")}</Button>
        <Button variant="secondary" onClick={props.onFull}>
          {props.full ? t("window.leaveFull") : t("window.full")}
        </Button>
        <ButtonMenu
          label={t("panel.more")}
          className={iconButton}
          entries={[
            {
              label: t("panel.rename"),
              onSelect: () => props.onDialog("rename"),
            },
            { label: t("panel.download"), onSelect: () => void download() },
            {
              label: t("panel.fullscreen"),
              onSelect: () => window.open(`/a/${view.artifact.slug}`, "_blank"),
            },
            {
              label: t("panel.delete"),
              danger: true,
              onSelect: () => props.onDialog("delete"),
            },
          ]}
        >
          ⋯
        </ButtonMenu>
      </div>
    </header>
  );
}

/**
 * An artifact in a window over the app, its conversation beside it (D-121,
 * D-126): its preview or its code, at any version, shared from here.
 */
export function ArtifactPanel({
  artifactId,
  conversation,
  full,
  onFull,
  onClose,
}: {
  artifactId: string;
  conversation: ReactNode;
  full: boolean;
  onFull: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("artifacts");
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [tab, setTab] = useState<"preview" | "code">("preview");
  const [sharing, setSharing] = useState(false);
  const [dialog, setDialog] = useState<Dialog>(null);
  const query = useArtifact(artifactId, version);
  const view = query.data;
  const [problems, onProblem] = usePageProblems(view?.contentUrl);
  return (
    <ArtifactWindow
      title={view?.artifact.title ?? ""}
      full={full}
      conversation={conversation}
      onClose={onClose}
    >
      <section className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-surface">
        {view === undefined ? (
          <p className="p-4 text-sm text-muted">
            {query.error ? t("panel.notFound") : t("panel.loading")}
          </p>
        ) : (
          <>
            <Header
              view={view}
              tab={tab}
              onTab={setTab}
              onVersion={setVersion}
              onShare={() => setSharing((open) => !open)}
              onDialog={setDialog}
              full={full}
              onFull={onFull}
              onClose={onClose}
            />
            {sharing ? (
              <SharePopover
                artifact={view.artifact}
                onClose={() => setSharing(false)}
              />
            ) : null}
            <OlderNote view={view} />
            <ProblemsBar
              artifactId={view.artifact.id}
              version={view.version}
              problems={problems}
            />
            {tab === "code" ? (
              <CodeView id={view.artifact.id} version={view.version} />
            ) : (
              <ArtifactPreview
                view={view}
                signedIn
                onProblem={onProblem}
                {...(view.version === view.artifact.version && {
                  editVersion: view.version,
                })}
              />
            )}
            {dialog === "rename" ? (
              <RenameDialog
                artifact={view.artifact}
                onClose={() => setDialog(null)}
              />
            ) : null}
            {dialog === "delete" ? (
              <DeleteDialog
                artifact={view.artifact}
                onClose={() => setDialog(null)}
                onDeleted={onClose}
              />
            ) : null}
          </>
        )}
      </section>
    </ArtifactWindow>
  );
}
