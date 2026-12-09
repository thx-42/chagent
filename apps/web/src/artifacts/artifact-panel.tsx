import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";
import { DeleteDialog, RenameDialog } from "./artifact-dialogs.tsx";
import { ArtifactPreview } from "./artifact-preview.tsx";
import { ArtifactWindow } from "./artifact-window.tsx";
import type { PageProblem } from "./bridge-host.ts";
import { CodeView } from "./code-view.tsx";
import { type Dialog, Header } from "./panel-header.tsx";
import { ProblemsBar, usePageProblems } from "./problems-bar.tsx";
import {
  type ArtifactView,
  useArtifact,
  useRestoreArtifact,
} from "./queries.ts";
import { SharePopover } from "./share-popover.tsx";

function PanelBody({
  view,
  tab,
  onProblem,
}: {
  view: ArtifactView;
  tab: "preview" | "code";
  onProblem: (problem: PageProblem) => void;
}) {
  return (
    <div
      className={cn(
        "flex min-h-0 flex-1 flex-col",
        // A design keeps its whole canvas; the rest sits in a frame.
        (tab === "code" || view.artifact.kind !== "design") &&
          "mx-5 mt-4 mb-5 overflow-hidden rounded-md border border-line bg-bg",
      )}
    >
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
    </div>
  );
}

function OlderNote({ view }: { view: ArtifactView }) {
  const { t } = useTranslation("artifacts");
  const restore = useRestoreArtifact(view.artifact.id);
  if (view.version === view.artifact.version) return null;
  return (
    <div className="mx-5 mt-4 flex flex-wrap items-center gap-2 rounded-md border border-line bg-raised px-3 py-2 text-sm">
      <span className="mr-auto">
        {t("panel.olderNote", { version: view.version })}
      </span>
      <Button
        variant="secondary"
        size="sm"
        disabled={restore.isPending}
        onClick={() => restore.mutate(view.version)}
      >
        {t("panel.restore")}
      </Button>
    </div>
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
      <section className="relative flex min-h-0 min-w-0 flex-1 flex-col bg-panel">
        {view === undefined ? (
          <p className="t3 p-4 text-sm">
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
            <PanelBody view={view} tab={tab} onProblem={onProblem} />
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
