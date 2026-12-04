import type { AgentSummary, SidebarMember } from "@chagent/shared";
import { Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useAgents } from "../agents/queries.ts";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { useComputer } from "../computer/queries.ts";
import { ScreenPanel } from "../computer/screen-panel.tsx";
import { useDms, useOpenDm } from "../dms/queries.ts";
import { ApiError } from "../lib/api.ts";
import { BrandLogo } from "../models/brand-logo.tsx";
import { ModelLabel } from "../models/model-label.tsx";
import { providerBrand } from "../models/provider-brand.ts";
import { useMe, useProviders } from "../onboarding/queries.ts";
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
function Identity({ member, workspaceName }: ContentProps) {
  const isAgent = member.kind === "agent";
  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-1 md:items-start md:pt-3">
      <h2 className="flex items-center gap-2 text-xl font-semibold">
        {member.displayName}
        <Badge variant={isAgent ? "agent" : "human"}>
          {isAgent ? "AGENT" : "HUMAIN"}
        </Badge>
      </h2>
      {member.title ? (
        <p className="text-sm font-medium text-accent">{member.title}</p>
      ) : null}
      <p className="text-sm text-muted">
        <span className="font-mono">@{member.handle}</span>
        {isAgent && workspaceName !== undefined ? ` · ${workspaceName}` : null}
      </p>
    </div>
  );
}

/** The model with its logo, and the provider it goes through. */
function ModelLine({ agent }: { agent: AgentSummary }) {
  const provider = useProviders(agent.workspaceId).data?.find(
    (entry) => entry.name === agent.provider,
  );
  const brand = provider ? providerBrand(provider.preset) : undefined;
  return (
    <div className="flex flex-col gap-0.5">
      <ModelLabel model={agent.model} />
      <span className="inline-flex items-center gap-1 text-xs text-muted">
        via {brand?.brand ? <BrandLogo brand={brand.brand} /> : null}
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
  return (
    <div className="flex w-full flex-col gap-2 md:w-auto md:flex-row md:pt-4">
      {canSendDm ? (
        <Button disabled={pending} onClick={onSendDm}>
          {pending ? "Ouverture…" : "Envoyer un message"}
        </Button>
      ) : null}
      {onScreen === undefined ? null : (
        <Button variant="secondary" onClick={onScreen}>
          Voir son écran
        </Button>
      )}
      {member.kind === "agent" && member.agentId !== undefined ? (
        <Link
          to="/agents/$agentId"
          params={{ agentId: member.agentId }}
          className="inline-flex min-h-[var(--touch)] items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-sunken"
          onClick={onClose}
        >
          Modifier
        </Link>
      ) : null}
    </div>
  );
}

function ProfileContent(props: ContentProps) {
  const { member, agent, error, onClose } = props;
  const isAgent = member.kind === "agent";
  return (
    <div className="relative flex flex-col gap-4 px-5 pb-5">
      <Button
        variant="ghost"
        size="icon"
        aria-label="Fermer"
        className="absolute -top-[4.5rem] right-2 bg-surface"
        onClick={onClose}
      >
        ×
      </Button>
      <div className="flex flex-col items-center gap-3 text-center md:flex-row md:items-start md:gap-4 md:text-left">
        <span className="-mt-10 grid size-20 flex-none place-items-center rounded-full border border-line bg-surface">
          <MemberAvatar member={member} size={64} />
        </span>
        <Identity {...props} />
        <Actions {...props} />
      </div>
      <div className="grid gap-4 border-t border-line pt-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <InfoSection title="À propos">
          {member.description === undefined || member.description === ""
            ? "Aucune description pour l’instant."
            : member.description}
        </InfoSection>
        {isAgent ? (
          <>
            <InfoSection title="Modèle">
              {agent === undefined ? "—" : <ModelLine agent={agent} />}
            </InfoSection>
            <InfoSection title="Fichier">{`${member.handle}.md`}</InfoSection>
          </>
        ) : null}
      </div>
      {error === undefined ? null : (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

function useDmSender(workspaceId: string | undefined, onClose: () => void) {
  const [error, setError] = useState<string>();
  const navigate = useNavigate();
  const dms = useDms();
  const openDm = useOpenDm();

  async function sendDm(agentId: string) {
    setError(undefined);
    try {
      const result = await openDm.mutateAsync(agentId);
      await dms.refetch();
      if (workspaceId === undefined) return;
      await navigate({
        to: "/w/$workspaceId/t/$threadId",
        params: { workspaceId, threadId: result.threadId },
      });
      onClose();
    } catch (failure) {
      setError(
        failure instanceof ApiError
          ? failure.message
          : "Le message privé n’a pas pu être ouvert.",
      );
    }
  }

  return { error, pending: openDm.isPending, sendDm };
}

export function ProfileCard({
  member,
  workspaceId,
  onClose,
}: {
  member: SidebarMember;
  workspaceId?: string;
  onClose: () => void;
}) {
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
      aria-label={`Profil de ${member.displayName}`}
      className={`m-auto ${screen && agentId ? "w-[min(64rem,calc(100vw-2rem))]" : "w-[min(46rem,calc(100vw-2rem))]"} rounded-md border border-line bg-surface p-0 text-ink shadow-soft backdrop:bg-black/40 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:m-0 max-md:w-full max-md:rounded-b-none`}
    >
      {screen && agentId !== undefined ? (
        <ScreenPanel
          agentId={agentId}
          agentName={member.displayName}
          onClose={() => setScreen(false)}
          className="w-full"
        />
      ) : (
        <>
          <div
            aria-hidden="true"
            className="h-20 rounded-t-md border-b border-line bg-accent-soft max-md:rounded-none"
            style={bannerStyle}
          />
          <ProfileContent
            member={member}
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
      )}
    </dialog>
  );
}
