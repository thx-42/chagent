import {
  messageSchema,
  type Project,
  type ProjectSession,
  type SessionResponder,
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
import { MenuSelect } from "../ui/menu-select.tsx";
import { ProjectOff } from "./project-off.tsx";
import {
  agentDraft,
  type ResponderDraft,
  ResponderPicker,
  responderOf,
} from "./responder-picker.tsx";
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
  responder?: SessionResponder;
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

function ForkIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="size-4 flex-none"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="6" cy="5" r="2.2" />
      <circle cx="6" cy="19" r="2.2" />
      <circle cx="18" cy="8" r="2.2" />
      <path d="M6 7.2v9.6M18 10.2c0 4-6 3.4-12 6.6" />
    </svg>
  );
}

/** Where the session works: in a branch of its own, or on the project's current one. */
function BranchSelect({
  ownBranch,
  onChange,
}: {
  ownBranch: boolean;
  onChange: (value: boolean) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <MenuSelect
      label={t("code.branch.label")}
      heading={t("code.branch.label")}
      value={ownBranch ? "new" : "current"}
      onChange={(id) => onChange(id === "new")}
      options={[
        {
          id: "new",
          label: t("code.branch.new"),
          hint: t("code.ownBranchHint"),
          icon: <ForkIcon />,
        },
        {
          id: "current",
          label: t("code.branch.current"),
          hint: t("code.branch.currentHint"),
          icon: <ForkIcon />,
        },
      ]}
    />
  );
}

/** The field and, under it, who works, who answers and where. */
function DraftBox({
  workspaceId,
  text,
  onText,
  onSend,
  canSend,
  editors,
  agentMemberId,
  onAgent,
  who,
  onWho,
  ownBranch,
  onOwnBranch,
}: {
  workspaceId: string;
  text: string;
  onText: (text: string) => void;
  onSend: () => void;
  canSend: boolean;
  editors: readonly { id: string; displayName: string }[];
  agentMemberId: string | undefined;
  onAgent: (id: string) => void;
  who: ResponderDraft;
  onWho: (next: ResponderDraft) => void;
  ownBranch: boolean;
  onOwnBranch: (value: boolean) => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line-2 bg-surface p-3 focus-within:shadow-[0_0_0_3px_var(--accent-soft)]">
      <textarea
        aria-label={t("code.draft.label")}
        // The page exists to be typed in.
        // biome-ignore lint/a11y/noAutofocus: asked for by opening a new session
        autoFocus
        rows={3}
        maxLength={10_000}
        value={text}
        onChange={(event) => onText(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || event.shiftKey) return;
          if (event.nativeEvent.isComposing) return;
          event.preventDefault();
          onSend();
        }}
        className="min-w-0 resize-none bg-transparent outline-none"
      />
      <div className="flex flex-wrap items-center gap-1">
        {editors.length > 1 ? (
          <MenuSelect
            label={t("code.agentLabel")}
            value={agentMemberId ?? ""}
            onChange={onAgent}
            options={editors.map((member) => ({
              id: member.id,
              label: member.displayName,
            }))}
          />
        ) : null}
        <ResponderPicker
          workspaceId={workspaceId}
          agentName={
            editors.find((member) => member.id === agentMemberId)
              ?.displayName ?? ""
          }
          value={who}
          onChange={onWho}
        />
        <span className="flex-1" />
        <BranchSelect ownBranch={ownBranch} onChange={onOwnBranch} />
        <button type="submit" className="btn btn-accent" disabled={!canSend}>
          {t("code.draft.send")}
        </button>
      </div>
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
  const [who, setWho] = useState(agentDraft);
  const responder = responderOf(who);
  const start = useStartSession(workspaceId, project.id);
  const text = typed ?? card?.title ?? "";
  const running = project.state === "running";
  const ready =
    running &&
    agentMemberId !== undefined &&
    responder !== undefined &&
    text.trim() !== "";
  const send = () => {
    if (!ready || start.isPending) return;
    start.mutate(
      {
        text: text.trim(),
        agentMemberId,
        ownBranch,
        cardId,
        ...(responder?.kind === "model" && { responder }),
      },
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
        <DraftBox
          workspaceId={workspaceId}
          text={text}
          onText={setTyped}
          onSend={send}
          canSend={ready && !start.isPending}
          editors={editors}
          agentMemberId={agentMemberId}
          onAgent={setChosen}
          who={who}
          onWho={setWho}
          ownBranch={ownBranch}
          onOwnBranch={setOwnBranch}
        />
      </form>
    </section>
  );
}
