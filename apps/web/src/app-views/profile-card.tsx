import type {
  AgentSummary,
  MemberStatus,
  SidebarMember,
} from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAgents } from "../agents/queries.ts";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { ProfileBanner } from "../avatar/profile-banner.tsx";
import { useComputer } from "../computer/queries.ts";
import { ScreenPanel } from "../computer/screen-panel.tsx";
import { useDmSender } from "../dms/use-dm-sender.ts";
import { cn } from "../lib/cn.ts";
import { formatMemberSince } from "../lib/member-since.ts";
import { ModelLine } from "../models/model-line.tsx";
import { useMe } from "../onboarding/queries.ts";
import { useStatusLabel, WithStatus } from "../presence/status-dot.tsx";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";
import { ProfileGroup } from "./profile-group.tsx";

function InfoSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 text-left">
      <h3 className="eyebrow">{title}</h3>
      <div className="mt-1 text-sm">{children}</div>
    </div>
  );
}

const dotClass: Record<MemberStatus, string> = {
  online: "",
  idle: "warn",
  dnd: "err",
  offline: "off",
  working: "busy",
  computing: "busy",
  waiting: "warn",
};

type ContentProps = {
  member: SidebarMember;
  status: MemberStatus | undefined;
  agent: AgentSummary | undefined;
  workspaceName: string | undefined;
  /** Where the card is opened: its group and place there. */
  workspaceId: string | undefined;
  canSendDm: boolean;
  pending: boolean;
  error: string | undefined;
  onSendDm: () => void;
  /** Opens the agent's screen, when it has a computer. */
  onScreen: (() => void) | undefined;
  onClose: () => void;
};

/** What being someone's own agent changes, said where one meets it. */
function PersonalNote({ member }: { member: SidebarMember }) {
  const { t } = useTranslation("rooms");
  const key = member.theirs ? "theirs" : member.away ? "away" : "home";
  return <p className="t3 text-xs">{t(`profileCard.personal.${key}`)}</p>;
}

/** Name with its tag, role and handle beside the avatar, as on Discord. */
function Identity({ member, status, workspaceName }: ContentProps) {
  const { t } = useTranslation("rooms");
  const label = useStatusLabel();
  const isAgent = member.kind === "agent";
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1 md:items-start md:pt-3">
      <h2 className="h2 flex items-center gap-2 text-xl">
        {member.displayName}
        <Badge variant={isAgent ? "agent" : "human"} size="tag">
          {isAgent ? t("badge.agent") : t("badge.human")}
        </Badge>
        {member.personal ? (
          <Badge size="tag">{t("badge.personal")}</Badge>
        ) : null}
      </h2>
      {member.title ? (
        <p className="text-sm font-medium text-accent">{member.title}</p>
      ) : null}
      <p className="t2 text-sm">
        <span className="mono">@{member.handle}</span>
        {isAgent && workspaceName !== undefined ? ` · ${workspaceName}` : null}
      </p>
      {status === undefined ? null : (
        <p className="t2 flex items-center gap-2 text-sm">
          <span aria-hidden="true" className={cn("dot", dotClass[status])} />
          {label(status)}
        </p>
      )}
    </div>
  );
}

function Actions({
  member,
  canSendDm,
  pending,
  onSendDm,
  onScreen,
  onClose,
}: ContentProps) {
  const { t } = useTranslation("rooms");
  return (
    <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row md:pt-4">
      {canSendDm ? (
        <Button variant="accent" disabled={pending} onClick={onSendDm}>
          {pending ? t("profileCard.opening") : t("profileCard.sendMessage")}
        </Button>
      ) : null}
      {onScreen === undefined ? null : (
        <Button variant="secondary" onClick={onScreen}>
          {t("profileCard.screen")}
        </Button>
      )}
      {member.kind === "agent" &&
      member.agentId !== undefined &&
      !member.theirs ? (
        <Link
          to="/agents/$agentId"
          params={{ agentId: member.agentId }}
          className="btn max-md:min-h-[var(--touch)]"
          onClick={onClose}
        >
          {t("profileCard.edit")}
        </Link>
      ) : null}
    </div>
  );
}

function ProfileContent(props: ContentProps) {
  const { t, i18n } = useTranslation("rooms");
  const { member, agent, error, onClose } = props;
  const isAgent = member.kind === "agent";
  return (
    <div className="relative flex flex-col gap-4 px-5 pb-5">
      <Button
        variant="ghost"
        size="icon"
        aria-label={t("profileCard.close")}
        className="absolute -top-[4.5rem] right-2 bg-bg/60"
        onClick={onClose}
      >
        ×
      </Button>
      <div className="flex flex-col items-center gap-3 text-center md:flex-row md:items-start md:gap-4 md:text-left">
        <span className="-mt-10 grid size-20 flex-none place-items-center rounded-full border border-line bg-panel">
          <WithStatus status={props.status}>
            <MemberAvatar member={member} size={64} />
          </WithStatus>
        </span>
        <Identity {...props} />
        <Actions {...props} />
      </div>
      <ProfileGroup member={member} workspaceId={props.workspaceId} />
      <div className="grid gap-4 border-t border-line pt-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <InfoSection title={t("profileCard.about")}>
          {member.description === undefined || member.description === ""
            ? t("profileCard.noDescription")
            : member.description}
        </InfoSection>
        {isAgent ? (
          <>
            <InfoSection title={t("profileCard.model")}>
              {agent === undefined ? "—" : <ModelLine agent={agent} />}
            </InfoSection>
            <InfoSection
              title={t("profileCard.file")}
            >{`${member.handle}.md`}</InfoSection>
          </>
        ) : null}
        {member.memberSince === undefined ? null : (
          <InfoSection title={t("profileCard.memberSince")}>
            {formatMemberSince(member.memberSince, i18n.language)}
          </InfoSection>
        )}
      </div>
      {member.personal ? <PersonalNote member={member} /> : null}
      {error === undefined ? null : (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function ProfileCard({
  member,
  status,
  workspaceId,
  onClose,
}: {
  member: SidebarMember;
  status?: MemberStatus | undefined;
  workspaceId?: string;
  onClose: () => void;
}) {
  const { t } = useTranslation("rooms");
  const dialogRef = useRef<HTMLDialogElement>(null);
  const agentId = member.agentId;
  const computer = useComputer(member.theirs ? undefined : agentId).data;
  const [screen, setScreen] = useState(false);
  const { error, pending, sendDm } = useDmSender(workspaceId, onClose);
  const me = useMe();
  const agents = useAgents();
  const agent = agents.data?.agents.find((item) => item.id === agentId);
  const workspaceName = me.data?.workspaces.find(
    (workspace) => workspace.id === agent?.workspaceId,
  )?.name;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-label={t("profileCard.label", { name: member.displayName })}
      className="pop m-auto w-[min(46rem,calc(100vw-2rem))] overflow-hidden rounded-xl p-0 text-ink backdrop:bg-bg/70 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:m-0 max-md:w-full max-md:rounded-b-none"
    >
      {screen && agentId !== undefined ? (
        <ScreenPanel
          agentId={agentId}
          agentName={member.displayName}
          onClose={() => setScreen(false)}
        />
      ) : null}
      <ProfileBanner
        url={member.bannerUrl ?? null}
        hue={member.appearance?.hue}
        className="rounded-t-xl max-md:rounded-none"
      />
      <ProfileContent
        member={member}
        status={status}
        agent={agent}
        workspaceName={workspaceName}
        workspaceId={workspaceId}
        canSendDm={
          member.kind === "agent" &&
          agentId !== undefined &&
          workspaceId !== undefined &&
          !member.theirs
        }
        pending={pending}
        error={error}
        onSendDm={() => {
          if (agentId !== undefined) void sendDm(agentId);
        }}
        onScreen={
          computer?.enabled === true && !member.away
            ? () => setScreen(true)
            : undefined
        }
        onClose={onClose}
      />
    </dialog>
  );
}
