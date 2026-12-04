import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { UnreadBadge } from "../dms/unread-badge.tsx";

function RoomsIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      fill="currentColor"
      className="size-6"
      aria-hidden="true"
    >
      <path
        d="M5 2h2v3h3V2h2v3h3v2h-3v3h3v2h-3v3h-2v-3H7v3H5v-3H2v-2h3V7H2V5h3Zm2 5v3h3V7Z"
        fillRule="evenodd"
      />
    </svg>
  );
}

function MessagesIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      fill="currentColor"
      className="size-6"
      aria-hidden="true"
    >
      <path
        d="M2 3h12v1h1v7h-1v1H7v1H5v1H3v-2H2v-1H1V4h1Zm1 2v5h2v1h1v-1h7V5Zm2 2h2v1H5Zm4 0h2v1H9Z"
        fillRule="evenodd"
      />
    </svg>
  );
}

function MeIcon() {
  return (
    <svg
      viewBox="0 0 16 16"
      shapeRendering="crispEdges"
      fill="currentColor"
      className="size-6"
      aria-hidden="true"
    >
      <path
        d="M6 2h4v1h1v4h-1v1H6V7H5V3h1Zm0 2v2h1v1h2V6h1V4H9V3H7v1ZM5 9h6v1h2v1h1v3H2v-3h1v-1h2Zm0 2v1H4v1h8v-1h-1v-1Z"
        fillRule="evenodd"
      />
    </svg>
  );
}

const TABS: readonly {
  to: "/" | "/messages" | "/settings";
  label: "rooms" | "messages" | "me";
  icon: ReactNode;
}[] = [
  { to: "/", label: "rooms", icon: <RoomsIcon /> },
  { to: "/messages", label: "messages", icon: <MessagesIcon /> },
  { to: "/settings", label: "me", icon: <MeIcon /> },
];

export function TabBar({ messagesUnread = 0 }: { messagesUnread?: number }) {
  const { t } = useTranslation("shell");
  return (
    <nav
      aria-label={t("tabs.label")}
      className="grid grid-cols-3 border-t border-line bg-surface"
    >
      {TABS.map((tab) => (
        <Link
          key={tab.to}
          to={tab.to}
          className="relative flex h-14 flex-col items-center justify-center gap-1 text-xs font-bold text-muted transition-colors hover:text-ink"
          activeProps={{
            className: "text-accent",
            "aria-current": "page",
          }}
        >
          {tab.icon}
          {tab.to === "/messages" ? (
            <span className="absolute right-2 top-1">
              <UnreadBadge count={messagesUnread} />
            </span>
          ) : null}
          {t(`tabs.${tab.label}`)}
        </Link>
      ))}
    </nav>
  );
}
