import type { AgentSummary, SidebarMember } from "@chagent/shared";
import { Link, useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useAgents } from "../agents/queries.ts";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { useComputer } from "../computer/queries.ts";
import { ScreenPanel } from "../computer/screen-panel.tsx";
import { useDms, useOpenDm } from "../dms/queries.ts";
import { ApiError } from "../lib/api.ts";
import { ModelLabel } from "../models/model-label.tsx";
import { useMe } from "../onboarding/queries.ts";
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
    <div className="mt-2 w-full text-left">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
        {title}
      </h3>
      <p className="mt-1 text-sm">{children}</p>
    </div>
  );
}

function ProfileContent({
  member,
  agent,
  workspaceName,
  canSendDm,
  pending,
  error,
  onSendDm,
  onScreen,
  onClose,
}: {
  member: SidebarMember;
  /** Opens the agent's screen, when it has a computer. */
  onScreen: (() => void) | undefined;
  agent: AgentSummary | undefined;
  workspaceName: string | undefined;
  canSendDm: boolean;
  pending: boolean;
  error: string | undefined;
  onSendDm: () => void;
  onClose: () => void;
}) {
  const isAgent = member.kind === "agent";
  return (
    <div className="-mt-10 flex flex-col items-center gap-2 px-4 pb-4 text-center">
      <span className="grid size-20 place-items-center rounded-full border border-line bg-surface">
        <MemberAvatar member={member} size={64} />
      </span>
      <div>
        <h2 className="text-xl font-semibold">{member.displayName}</h2>
        {member.title ? (
          <p className="text-sm font-medium text-accent">{member.title}</p>
        ) : null}
        <p className="font-mono text-sm text-muted">@{member.handle}</p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-1">
        <Badge variant={isAgent ? "agent" : "human"}>
          {isAgent ? "AGENT" : "HUMAIN"}
        </Badge>
        {isAgent && workspaceName !== undefined ? (
          <Badge>{workspaceName}</Badge>
        ) : null}
        {isAgent && agent !== undefined ? (
          <Badge>{agent.provider}</Badge>
        ) : null}
      </div>
      <InfoSection title="À propos">
        {member.description === undefined || member.description === ""
          ? "Aucune description pour l’instant."
          : member.description}
      </InfoSection>
      {isAgent ? (
        <>
          <InfoSection title="Modèle">
            {agent === undefined ? "—" : <ModelLabel model={agent.model} />}
          </InfoSection>
          <InfoSection title="Fichier">{`${member.handle}.md`}</InfoSection>
        </>
      ) : null}
      <p className="mt-2 font-mono text-xs uppercase tracking-wide text-muted">
        Membre
      </p>
      {canSendDm ? (
        <Button className="w-full" disabled={pending} onClick={onSendDm}>
          {pending ? "Ouverture…" : "Envoyer un message"}
        </Button>
      ) : null}
      {onScreen === undefined ? null : (
        <Button variant="secondary" className="w-full" onClick={onScreen}>
          Voir son écran
        </Button>
      )}
      {isAgent && member.agentId !== undefined ? (
        <Link
          to="/agents/$agentId"
          params={{ agentId: member.agentId }}
          className="text-sm font-semibold text-accent underline"
          onClick={onClose}
        >
          Modifier
        </Link>
      ) : null}
      {error === undefined ? null : (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
      <Button variant="secondary" className="w-full" onClick={onClose}>
        Fermer
      </Button>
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
      className={`m-auto ${screen && agentId ? "w-[min(64rem,calc(100vw-2rem))]" : "w-[min(24rem,calc(100vw-2rem))]"} rounded-md border border-line bg-surface p-0 text-ink shadow-soft backdrop:bg-black/40 max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:top-auto max-md:m-0 max-md:w-full max-md:rounded-b-none`}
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
