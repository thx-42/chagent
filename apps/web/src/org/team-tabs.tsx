import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { OrgPage } from "./org-page.tsx";

/** The two views of the Team space: the org chart and what the agents say to each other. */
export function TeamTabs({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("rooms");
  const tab = "h-7 px-3 no-underline";
  return (
    <nav aria-label={t("spaces.org")} className="seg">
      <Link
        to="/w/$workspaceId/org"
        params={{ workspaceId }}
        className={tab}
        activeProps={{ className: "on" }}
      >
        {t("org.title")}
      </Link>
      <Link
        to="/w/$workspaceId/agent-talks"
        params={{ workspaceId }}
        className={tab}
        activeProps={{ className: "on" }}
      >
        {t("spaces.agentTalks")}
      </Link>
    </nav>
  );
}

/** A page of the Team space, under its tabs. */
export function TeamFrame({
  workspaceId,
  children,
}: {
  workspaceId: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-14 flex-none items-center border-b border-line px-5">
        <TeamTabs workspaceId={workspaceId} />
      </div>
      {children}
    </div>
  );
}

/** The org chart, first tab of the Team space. */
export function TeamOrgPage({ workspaceId }: { workspaceId: string }) {
  return (
    <TeamFrame workspaceId={workspaceId}>
      <OrgPage workspaceId={workspaceId} />
    </TeamFrame>
  );
}
