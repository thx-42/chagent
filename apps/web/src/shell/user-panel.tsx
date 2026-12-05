import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { useMe } from "../onboarding/queries.ts";
import { useMyPresence } from "../presence/queries.ts";
import { useStatusLabel, WithStatus } from "../presence/status-dot.tsx";
import { StatusMenu } from "../presence/status-menu.tsx";

function GearIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      fill="currentColor"
      className="size-5"
      aria-hidden="true"
    >
      <path
        d="M7 1h2v2h2V2h2v2h-1v2h3v4h-3v2h1v2h-2v-1H9v2H7v-2H5v1H3v-2h1v-2H1V6h3V4H3V2h2v1h2Zm0 5v4h2V6Z"
        fillRule="evenodd"
      />
    </svg>
  );
}

/**
 * Bottom of the room column, as on Discord: oneself, the "+" and the settings.
 * Its band has the same height as the composer's, so the two borders line up.
 */
export function UserPanel({ createMenu }: { createMenu?: ReactNode }) {
  const { t } = useTranslation("shell");
  const profile = useMe().data?.user;
  const { mine, choose } = useMyPresence();
  const label = useStatusLabel();
  if (profile === undefined) return null;
  const member = {
    id: profile.id,
    kind: "human" as const,
    handle: profile.handle,
    displayName: profile.displayName,
    avatarUrl: profile.avatarUrl,
    ...(profile.appearance && { appearance: profile.appearance }),
  };
  return (
    <div className="flex items-center gap-1 border-t border-line bg-surface px-2 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">
      <StatusMenu current={mine?.choice} onChoose={choose.mutate}>
        <WithStatus status={mine?.status}>
          <MemberAvatar member={member} size={32} />
        </WithStatus>
      </StatusMenu>
      <Link
        to="/settings"
        search={{ section: "profile" }}
        title={t("user.editProfile")}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-sm p-1 hover:bg-sunken"
      >
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="truncate text-sm font-semibold">
            {profile.displayName}
          </span>
          <span className="truncate text-xs text-muted">
            {mine === undefined
              ? `@${profile.handle}`
              : mine.choice === "invisible"
                ? t("status.choice.invisible")
                : label(mine.status)}
          </span>
        </span>
      </Link>
      {createMenu}
      <Link
        to="/settings"
        search={{}}
        aria-label={t("user.settings")}
        title={t("user.settings")}
        className="grid size-[var(--touch)] place-items-center rounded-sm text-muted hover:bg-sunken hover:text-ink"
      >
        <GearIcon />
      </Link>
    </div>
  );
}
