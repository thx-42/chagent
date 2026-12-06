import type { AgentSummary } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { ProfileBanner } from "../avatar/profile-banner.tsx";
import { formatMemberSince } from "../lib/member-since.ts";
import { ModelLabel } from "../models/model-label.tsx";
import { Button } from "../ui/button.tsx";

const linkClass =
  "inline-flex min-h-[var(--touch)] items-center justify-center rounded-md border border-line bg-surface px-4 text-sm font-semibold text-ink hover:bg-sunken";
const fieldClass = "flex flex-col gap-0.5";
const termClass = "text-xs font-semibold uppercase tracking-wide text-muted";

function ProfileDetails({
  agent,
  workspaceName,
}: {
  agent: AgentSummary;
  workspaceName: string;
}) {
  const { t, i18n } = useTranslation("agents");
  return (
    <>
      <div className="flex flex-col items-center gap-2 text-center">
        <CatAvatar
          seed={agent.handle}
          kind="agent"
          appearance={agent.appearance}
          size={96}
        />
        <h2 className="text-lg font-semibold">{agent.name}</h2>
        {agent.title === "" ? null : (
          <p className="text-sm font-medium text-accent">{agent.title}</p>
        )}
        <p className="font-mono text-xs text-muted">@{agent.handle}</p>
      </div>
      <p className="text-sm">
        {agent.description === ""
          ? t("profilePanel.noDescription")
          : agent.description}
      </p>
      <dl className="flex flex-col gap-2 text-sm">
        <div className={fieldClass}>
          <dt className={termClass}>{t("profilePanel.model")}</dt>
          <dd>
            <ModelLabel model={agent.model} />
          </dd>
        </div>
        <div className={fieldClass}>
          <dt className={termClass}>{t("profilePanel.workspace")}</dt>
          <dd>{workspaceName}</dd>
        </div>
        {agent.memberSince === undefined ? null : (
          <div className={fieldClass}>
            <dt className={termClass}>{t("profilePanel.memberSince")}</dt>
            <dd>{formatMemberSince(agent.memberSince, i18n.language)}</dd>
          </div>
        )}
      </dl>
    </>
  );
}

function PanelActions({
  agent,
  pending,
  onSendDm,
}: {
  agent: AgentSummary;
  pending: boolean;
  onSendDm: (agent: AgentSummary) => void;
}) {
  const { t } = useTranslation("agents");
  return (
    <div className="flex flex-col gap-2">
      <Button disabled={pending} onClick={() => onSendDm(agent)}>
        {t("list.dm")}
      </Button>
      <Link
        to="/agents/$agentId"
        params={{ agentId: agent.id }}
        className={linkClass}
      >
        {t("profilePanel.open")}
      </Link>
    </div>
  );
}

/** Who the chosen agent is, in the home's right column. */
export function AgentProfilePanel({
  agent,
  workspaceName,
  pending,
  onSendDm,
  onClose,
}: {
  agent: AgentSummary;
  workspaceName: string;
  pending: boolean;
  onSendDm: (agent: AgentSummary) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("agents");
  return (
    <section
      aria-label={t("profilePanel.label")}
      className="flex flex-col gap-4"
    >
      <ProfileBanner url={agent.bannerUrl ?? null} hue={agent.appearance.hue} />
      <Button variant="ghost" className="self-end" onClick={onClose}>
        {t("profilePanel.close")}
      </Button>
      <ProfileDetails agent={agent} workspaceName={workspaceName} />
      <PanelActions agent={agent} pending={pending} onSendDm={onSendDm} />
    </section>
  );
}
