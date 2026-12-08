import type { ProjectSession, SessionDiffScope } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import {
  useCheckpoints,
  useRestoreCheckpoint,
  useSessionDiff,
  useSessionDiffLines,
} from "./review-queries.ts";

const scopes: readonly SessionDiffScope[] = [
  "turn",
  "uncommitted",
  "commits",
  "branch",
];

const lineClass = {
  add: "bg-ok/10 text-ok",
  del: "bg-danger/10 text-danger",
  hunk: "bg-raised text-ink-3",
  context: "text-ink-2",
} as const;

const mark = { add: "+", del: "−", hunk: " ", context: " " } as const;

function Lines({
  workspaceId,
  session,
  scope,
  turn,
  path,
}: {
  workspaceId: string;
  session: ProjectSession;
  scope: SessionDiffScope;
  turn: number;
  path: string;
}) {
  const { t } = useTranslation("projects");
  const lines = useSessionDiffLines(workspaceId, session, scope, turn, path);
  if (lines.data === undefined) return null;
  if (lines.data.binary) {
    return <p className="t3 px-3 py-2 text-sm">{t("code.diff.binary")}</p>;
  }
  return (
    <pre className="mono overflow-x-auto border-t border-line py-1 text-[12px] leading-5">
      {lines.data.lines.map((line, index) => (
        <div
          // A diff has no stable ids: the order is its identity.
          // biome-ignore lint/suspicious/noArrayIndexKey: see above
          key={index}
          className={cn("flex whitespace-pre px-3", lineClass[line.kind])}
        >
          <span className="w-9 flex-none select-none pr-2 text-right text-ink-3">
            {line.newLine ?? line.oldLine ?? ""}
          </span>
          <span className="w-4 flex-none select-none">{mark[line.kind]}</span>
          <span>{line.text}</span>
        </div>
      ))}
    </pre>
  );
}

/**
 * A session's work to review (D-178): what the last turn, the uncommitted
 * files, the commits or the whole branch changed, file by file, and a way
 * back to the files a turn left (D-177).
 */
export function SessionDiff({
  workspaceId,
  session,
  active,
}: {
  workspaceId: string;
  session: ProjectSession;
  /** Polling waits for the panel to be shown. */
  active: boolean;
}) {
  const { t } = useTranslation("projects");
  const [scope, setScope] = useState<SessionDiffScope>("uncommitted");
  const [open, setOpen] = useState<string | undefined>(undefined);
  const live = session.state === "active";
  const checkpoints = useCheckpoints(workspaceId, session, active && live);
  const last = checkpoints.data?.at(-1)?.n ?? 1;
  const diff = useSessionDiff(
    workspaceId,
    session,
    scope,
    last,
    active && live,
  );
  const restore = useRestoreCheckpoint(workspaceId, session);
  const files = diff.data?.files ?? [];
  if (!live) return <p className="t3 p-4 text-sm">{t("code.diff.over")}</p>;
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-2">
        <div className="seg">
          {scopes.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={scope === name}
              className={cn(scope === name && "on")}
              onClick={() => {
                setScope(name);
                setOpen(undefined);
              }}
            >
              {t(`code.diff.scope.${name}`)}
            </button>
          ))}
        </div>
        {scope === "turn" && checkpoints.data?.length ? (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={restore.isPending}
            onClick={() => restore.mutate(last)}
          >
            {t("code.diff.restore", { n: last })}
          </button>
        ) : null}
      </div>
      {restore.isError ? (
        <p role="alert" className="px-3 py-2 text-sm text-danger">
          {restore.error.message}
        </p>
      ) : null}
      {files.length === 0 ? (
        <p className="t3 p-4 text-sm">{t("code.diff.empty")}</p>
      ) : null}
      {files.map((file) => (
        <div key={file.path} className="flex flex-col">
          <button
            type="button"
            aria-expanded={open === file.path}
            onClick={() => setOpen(open === file.path ? undefined : file.path)}
            className="flex h-8 items-center gap-2 px-3 text-left text-[13px] hover:bg-hover"
          >
            <span className="mono min-w-0 flex-1 truncate">{file.path}</span>
            <span className="num text-ok">+{file.added}</span>
            <span className="num text-danger">−{file.removed}</span>
          </button>
          {open === file.path ? (
            <Lines
              workspaceId={workspaceId}
              session={session}
              scope={scope}
              turn={last}
              path={file.path}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}
