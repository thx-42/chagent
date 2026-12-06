import {
  agentAppearanceSchema,
  type SidebarMember,
  type ThreadState,
} from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSidebar } from "../app-views/queries.ts";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { Conversation } from "../chat/conversation.tsx";
import { ProposalForm } from "../chat/proposal-form.tsx";
import { useDms } from "../dms/queries.ts";
import { Button } from "../ui/button.tsx";
import { wovenClass } from "../ui/woven.ts";
import { DiscardButton } from "./discard-button.tsx";
import { givenAnswers, previewAppearance } from "./preview.ts";

const fallback = agentAppearanceSchema.parse({ hue: 45, pattern: "solid" });

function Preview({
  member,
  state,
  onApplied,
  onDiscarded,
}: {
  member: SidebarMember;
  state: ThreadState | undefined;
  onApplied: () => void;
  onDiscarded: () => void;
}) {
  const { t } = useTranslation("birth");
  const [manual, setManual] = useState(false);
  const messages = state?.messages ?? [];
  const appearance = previewAppearance(member.appearance ?? fallback, messages);
  const proposal = messages.findLast((m) => m.card?.kind === "profile")?.card;
  const name =
    proposal?.kind === "profile"
      ? t("proposedName", { name: proposal.name })
      : member.displayName;
  return (
    <aside
      aria-label={t("preview")}
      className="order-first flex max-h-[45dvh] flex-none flex-col gap-3 overflow-y-auto border-b border-line bg-sunken p-3 md:order-last md:max-h-none md:w-96 md:border-b-0 md:border-l md:p-5"
    >
      <div
        className={`${wovenClass} flex items-center gap-3 rounded-md p-3 md:flex-col md:py-6`}
      >
        <div className="md:hidden">
          <CatAvatar
            seed={member.handle}
            kind="agent"
            appearance={appearance}
            size={72}
          />
        </div>
        <div className="hidden md:block">
          <CatAvatar
            seed={member.handle}
            kind="agent"
            appearance={appearance}
            size={180}
          />
        </div>
        <strong className="text-lg">{name}</strong>
      </div>
      <dl className="hidden flex-col gap-2 text-sm md:flex">
        {givenAnswers(messages).map((entry) => (
          <div key={entry.question}>
            <dt className="text-muted">{entry.question}</dt>
            <dd>{entry.answer}</dd>
          </div>
        ))}
      </dl>
      <Button variant="ghost" onClick={() => setManual((open) => !open)}>
        {t(manual ? "backToChat" : "fillMyself")}
      </Button>
      {manual && member.agentId !== undefined ? (
        <ProposalForm
          agentId={member.agentId}
          currentHandle={member.handle}
          initial={{ name: "", handle: "", appearance }}
          onApplied={onApplied}
        />
      ) : null}
      {member.agentId === undefined ? null : (
        <div className="flex flex-col md:mt-auto">
          <DiscardButton agentId={member.agentId} onDiscarded={onDiscarded} />
        </div>
      )}
    </aside>
  );
}

function useBornAgent(workspaceId: string, threadId: string) {
  const sidebar = useSidebar(workspaceId);
  const dms = useDms();
  const dm = dms.data?.dms.find((entry) =>
    entry.threads.some((thread) => thread.id === threadId),
  );
  const members = sidebar.data?.members ?? [];
  const member = members.find(
    (entry) => entry.agentId !== undefined && entry.agentId === dm?.agentId,
  );
  return { members, member };
}

/** Where a new agent works out who it is, by talking with its human. */
export function BirthRoom({
  workspaceId,
  threadId,
  onBorn,
  onDiscarded,
}: {
  workspaceId: string;
  threadId: string;
  onBorn: () => void;
  onDiscarded: () => void;
}) {
  const { t } = useTranslation("birth");
  const { members, member } = useBornAgent(workspaceId, threadId);
  if (member === undefined) {
    return (
      <p className="p-6 text-center text-sm text-muted">{t("arriving")}</p>
    );
  }
  return (
    <Conversation
      workspaceId={workspaceId}
      threadId={threadId}
      title={t("title")}
      members={members}
      onApplied={onBorn}
      skippable={false}
      aside={(state) => (
        <Preview
          member={member}
          state={state}
          onApplied={onBorn}
          onDiscarded={onDiscarded}
        />
      )}
    />
  );
}
