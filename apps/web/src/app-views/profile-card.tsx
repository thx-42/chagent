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
import { useComputer } from "../computer/queries.ts";
import { ScreenPanel } from "../computer/screen-panel.tsx";
import { useDmSender } from "../dms/use-dm-sender.ts";
import { formatMemberSince } from "../lib/member-since.ts";
import { BrandLogo } from "../models/brand-logo.tsx";
import { ModelLabel } from "../models/model-label.tsx";
import { providerBrand } from "../models/provider-brand.ts";
import { useMe, useProviders } from "../onboarding/queries.ts";
import { useStatusLabel, WithStatus } from "../presence/status-dot.tsx";
import { Badge } from "../ui/badge.tsx";
import { Button } from "../ui/button.tsx";

function InfoSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0 text-left">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
        {title}
      </h3>
      <div className="mt-1 text-sm">{children}</div>
    </div>
  );
}

type ContentProps = {
  member: SidebarMember;
  status: MemberStatus | undefined;
  agent: AgentSummary | undefined;
  workspaceName: string | undefined;
  canSendDm: boolean;
  pending: boolean;
  error: string | undefined;
  onSendDm: () => void;
  /** Opens the agent's screen, when it has a computer. */
  onScreen: (() => void) | undefined;
  onClose: () => void;
};

/** Name with its tag, role and handle beside the avatar, as on Discord. */
function Identity({ member, status, workspaceName }: ContentProps) {
  const { t } = useTranslation("rooms");
  const label = useStatusLabel();
  const isAgent = member.kind === "agent";
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1 md:items-start md:pt-3">
      <h2 className="flex items-center gap-2 text-xl font-semibold">
        {member.displayName}
        <Badge variant={isAgent ? "agent" : "human"}>
          {isAgent ? t("badge.agent") : t("badge.human")}
        </Badge>
      </h2>
      {member.title ? (
        <p className="text-sm font-medium text-accent">{member.title}</p>
      ) : null}
      <p className="text-sm text-muted">
        <span className="font-mono">@{member.handle}</span>
        {isAgent && workspaceName !== undefined ? ` · ${workspaceName}` : null}
      </p>
      {status === undefined ? null : <p className="text-sm">{label(status)}</p>}
    </div>
  );
}

/** The model with its logo, and the provider it goes through. */
function ModelLine({ agent }: { agent: AgentSummary }) {
  const { t } = useTranslation("rooms");
  const provider = useProviders(agent.workspaceId).data?.find(
    (entry) => entry.name === agent.provider,
  );
  const brand = provider ? providerBrand(provider.preset) : undefined;
  return (
    <div className="flex flex-col gap-0.5">
      <ModelLabel model={agent.model} />
      <span className="inline-flex items-center gap-1 text-xs text-muted">
        {t("profileCard.via")}{" "}
        {brand?.brand ? <BrandLogo brand={brand.brand} /> : null}
        {brand?.label ?? agent.provider}
      </span>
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
        <Button disabled={pending} onClick={onSendDm}>
          {pending ? t("profileCard.opening") : t("profileCard.sendMessage")}
        </Button>
      ) : null}
      {onScreen === undefined ? null : (
        <Button variant="secondary" onClick={onScreen}>
          {t("profileCard.screen")}
        </Button>
      )}
      {member.kind === "agent" && member.agentId !== undefined ? (
        <Link
          to="/agents/$agentId"
          params={{ agentId: member.agentId }}
          className="inline-flex min-h-[var(--touch)] items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-sunken"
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
        className="absolute -top-[4.5rem] right-2 bg-surface"
        onClick={onClose}
      >
        ×
      </Button>
      <div className="flex flex-col items-center gap-3 text-center md:flex-row md:items-start md:gap-4 md:text-left">
        <span className="-mt-10 grid size-20 flex-none place-items-center rounded-full border border-line bg-surface">
          <WithStatus status={props.status}>
            <MemberAvatar member={member} size={64} />
          </WithStatus>
        </span>
        <Identity {...props} />
        <Actions {...props} />
      </div>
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
  const computer = useComputer(agentId).data;
  const [screen, setScreen] = useState(false);
  const { error, pending, sendDm } = useDmSender(workspaceId, onClose);
  const me = useMe();
  const agents = useAgents();
  const agent = agents.data?.agents.find((item) => item.id === agentId);
  const workspaceName = me.data?.workspaces.find(
    (workspace) => workspace.id === agent?.workspaceId,
  )?.name;
  const hue = member.appearance?.hue;
  const bannerStyle =
    member.kind === "agent" && hue !== undefined
      ? { backgroundColor: `hsl(${hue} 70% 86%)` }
      : undefined;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      aria-label={t("profileCard.label", { name: member.displayName })}
      className="m-auto w-[min(46rem,calc(100vw-2rem))] rounded-md border border-line bg-surface p-0 text-ink shadow-soft backdrop:bg-black/40 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:m-0 max-md:w-full max-md:rounded-b-none"
    >
      {screen && agentId !== undefined ? (
        <ScreenPanel
          agentId={agentId}
          agentName={member.displayName}
          onClose={() => setScreen(false)}
        />
      ) : null}
      <>
        <div
          aria-hidden="true"
          className="h-20 rounded-t-md border-b border-line bg-accent-soft max-md:rounded-none"
          style={bannerStyle}
        />
        <ProfileContent
          member={member}
          status={status}
          agent={agent}
          workspaceName={workspaceName}
          canSendDm={
            member.kind === "agent" &&
            agentId !== undefined &&
            workspaceId !== undefined
          }
          pending={pending}
          error={error}
          onSendDm={() => {
            if (agentId !== undefined) void sendDm(agentId);
          }}
          onScreen={
            computer?.enabled === true ? () => setScreen(true) : undefined
          }
          onClose={onClose}
        />
      </>
    </dialog>
  );
}
