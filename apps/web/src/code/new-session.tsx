import {
  messageSchema,
  type Project,
  type ProjectSession,
  type SidebarMember,
} from "@felis/shared";
import { useMutation } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSidebar } from "../app-views/queries.ts";
import { useCardIndex } from "../board/board-queries.ts";
import { api } from "../lib/api.ts";
import {
  useProjectAgentRights,
  useProjectLead,
} from "../projects/agent-queries.ts";
import { errorText } from "../settings/errors.ts";
import { ProjectOff } from "./project-off.tsx";
import { useCreateSession } from "./sessions-queries.ts";

/** A title from what is asked, until the first answer gives a better one. */
export function draftTitle(message: string): string {
  const line = message.trim().split("\n")[0] ?? "";
  return line.length > 60 ? `${line.slice(0, 59).trimEnd()}…` : line;
}

/** The agents that may edit the project, and the one that takes the session. */
function useEditors(workspaceId: string, projectId: string) {
  const members = useSidebar(workspaceId).data?.members ?? [];
  const rights = useProjectAgentRights(workspaceId, projectId).data;
  const lead = useProjectLead(workspaceId, projectId).data?.lead;
  const editors = members.filter(
    (member) =>
      member.kind === "agent" &&
      rights?.agents.some(
        (entry) => entry.agentId === member.agentId && entry.right === "edit",
      ),
  );
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const leadId = lead?.kind === "agent" ? lead.memberId : undefined;
  const agentMemberId =
    chosen ??
    editors.find((member) => member.id === leadId)?.id ??
    editors[0]?.id;
  return { editors, agentMemberId, setChosen, loaded: rights !== undefined };
}

type Draft = {
  text: string;
  agentMemberId: string;
  ownBranch: boolean;
  cardId: string | undefined;
};

/** Opens the session, then says the first message in it. */
function useStartSession(workspaceId: string, projectId: string) {
  const create = useCreateSession(workspaceId, projectId);
  // A message refused after the session opened is retried in the same one.
  const opened = useRef<ProjectSession | null>(null);
  return useMutation({
    mutationFn: async ({ text, cardId, ...input }: Draft) => {
      opened.current ??= await create.mutateAsync({
        ...input,
        title: draftTitle(text),
        ...(cardId === undefined ? {} : { cardId }),
      });
      await api(
        `/api/threads/${encodeURIComponent(opened.current.threadId)}/messages`,
        messageSchema,
        { method: "POST", body: { bodyMd: text, mentions: { members: [] } } },
      );
      return opened.current;
    },
  });
}

/** Who works, and whether in a branch of its own: under the message. */
function Options({
  editors,
  agentMemberId,
  onAgent,
  ownBranch,
  onOwnBranch,
}: {
  editors: readonly SidebarMember[];
  agentMemberId: string | undefined;
  onAgent: (id: string) => void;
  ownBranch: boolean;
  onOwnBranch: (value: boolean) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <select
        aria-label={t("code.agentLabel")}
        className="input h-9 w-auto"
        value={agentMemberId ?? ""}
        onChange={(event) => onAgent(event.target.value)}
      >
        {editors.map((member) => (
          <option key={member.id} value={member.id}>
            {member.displayName}
          </option>
        ))}
      </select>
      <label
        className="flex items-center gap-2"
        title={t("code.ownBranchHint")}
      >
        <input
          type="checkbox"
          checked={ownBranch}
          onChange={(event) => onOwnBranch(event.target.checked)}
        />
        {t("code.ownBranch")}
      </label>
    </div>
  );
}

/**
 * A new session, straight in its chat (D-219): no dialog and no name to give.
 * It exists from its first message on, which also names it.
 */
export function NewSession({
  workspaceId,
  project,
  cardId,
  onCreated,
}: {
  workspaceId: string;
  project: Project;
  cardId: string | undefined;
  onCreated: (session: ProjectSession) => void;
}) {
  const { t } = useTranslation("projects");
  const card = useCardIndex(workspaceId).data?.cards.find(
    (entry) => entry.id === cardId,
  );
  const { editors, agentMemberId, setChosen, loaded } = useEditors(
    workspaceId,
    project.id,
  );
  const [typed, setTyped] = useState<string | undefined>(undefined);
  const [ownBranch, setOwnBranch] = useState(true);
  const start = useStartSession(workspaceId, project.id);
  const text = typed ?? card?.title ?? "";
  const running = project.state === "running";
  const ready = running && agentMemberId !== undefined && text.trim() !== "";
  const send = () => {
    if (!ready || start.isPending) return;
    start.mutate(
      { text: text.trim(), agentMemberId, ownBranch, cardId },
      { onSuccess: onCreated },
    );
  };
  return (
    <section className="flex h-full min-h-0 flex-col justify-end gap-3 overflow-auto bg-bg px-6 pb-5">
      <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center">
        <h2 className="h1">{t("code.draft.heading")}</h2>
        <p className="t3 text-sm">{t("code.draft.hint")}</p>
        {running ? null : (
          <div className="flex flex-col pt-4">
            <ProjectOff workspaceId={workspaceId} projectId={project.id} />
          </div>
        )}
      </div>
      <form
        className="mx-auto flex w-full max-w-[760px] flex-col gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          send();
        }}
      >
        {loaded && editors.length === 0 ? (
          <p role="note" className="t3 text-sm">
            {t("code.noEditor")}
          </p>
        ) : null}
        {start.isError ? (
          <p role="alert" className="text-danger text-sm">
            {errorText(start.error)}
          </p>
        ) : null}
        <div className="flex items-end gap-2 rounded-lg border border-line-2 bg-surface p-3 focus-within:shadow-[0_0_0_3px_var(--accent-soft)]">
          <textarea
            aria-label={t("code.draft.label")}
            // The page exists to be typed in.
            // biome-ignore lint/a11y/noAutofocus: asked for by opening a new session
            autoFocus
            rows={3}
            maxLength={10_000}
            value={text}
            onChange={(event) => setTyped(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey) return;
              if (event.nativeEvent.isComposing) return;
              event.preventDefault();
              send();
            }}
            className="min-w-0 flex-1 resize-none bg-transparent outline-none"
          />
          <button
            type="submit"
            className="btn btn-accent"
            disabled={!ready || start.isPending}
          >
            {t("code.draft.send")}
          </button>
        </div>
        <Options
          editors={editors}
          agentMemberId={agentMemberId}
          onAgent={setChosen}
          ownBranch={ownBranch}
          onOwnBranch={setOwnBranch}
        />
      </form>
    </section>
  );
}
