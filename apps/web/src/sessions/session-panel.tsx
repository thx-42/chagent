import type { Session } from "@felis/shared";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { newThread, useEnterThread } from "../app-views/branch-api.ts";
import { ButtonMenu, RightClickMenu } from "../app-views/menu.tsx";
import {
  RoomDialog,
  type RoomDialogRequest,
} from "../app-views/room-dialog.tsx";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";
import { Input } from "../ui/input.tsx";
import { useSessions } from "./queries.ts";
import { ByAge, whenSaid } from "./session-list.tsx";
import { searchSessions, useSideView } from "./side-view.ts";

function Row({
  workspaceId,
  session,
  current,
  ask,
}: {
  workspaceId: string;
  session: Session;
  current: boolean;
  ask: (request: RoomDialogRequest) => void;
}) {
  const { t } = useTranslation(["chat", "rooms"]);
  const target = {
    type: "thread" as const,
    id: session.threadId,
    name: session.title,
  };
  const entries = [
    {
      label: t("rooms:entries.rename"),
      onSelect: () => ask({ kind: "rename", target }),
    },
    {
      label: t("rooms:entries.remove"),
      danger: true,
      onSelect: () => ask({ kind: "delete", target }),
    },
  ];
  return (
    <RightClickMenu entries={entries}>
      <div
        className={cn(
          "group relative rounded-md border border-transparent hover:bg-hover",
          current && "border-line-2 bg-raised",
        )}
      >
        <Link
          to="/w/$workspaceId/t/$threadId"
          params={{ workspaceId, threadId: session.threadId }}
          aria-current={current ? "page" : undefined}
          className="block px-2.5 py-2 no-underline"
        >
          <span className="flex items-baseline justify-between gap-2">
            <span className="truncate text-sm font-semibold text-ink">
              {session.title}
            </span>
            <span className="t3 flex-none text-xs">
              {whenSaid(session.lastAt)}
            </span>
          </span>
          <span className="t3 line-clamp-2 text-xs">
            {session.summary ?? session.excerpt}
          </span>
        </Link>
        <ButtonMenu
          label={t("sessions.actions", { name: session.title })}
          entries={entries}
          className="absolute right-1 bottom-1 grid size-6 place-items-center rounded-sm bg-raised text-ink-3 opacity-0 hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
        >
          ⋯
        </ButtonMenu>
      </div>
    </RightClickMenu>
  );
}

/** The conversations of one room or agent, to go back to or start anew. */
export function SessionPanel({
  workspaceId,
  channelId,
  threadId,
}: {
  workspaceId: string;
  channelId: string;
  threadId: string;
}) {
  const { t } = useTranslation("chat");
  const { query } = useSideView();
  const [request, setRequest] = useState<RoomDialogRequest>();
  const enter = useEnterThread(workspaceId);
  const found = useSessions(workspaceId, { channelId, query, at: threadId });
  const sessions = found.data?.sessions ?? [];
  return (
    <div className="flex flex-col gap-2.5 p-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold">{t("sessions.title")}</h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={() =>
            void newThread(threadId).then((created) => enter(created.id))
          }
        >
          + {t("sessions.new")}
        </Button>
      </div>
      <Input
        type="search"
        aria-label={t("sessions.search")}
        placeholder={t("sessions.search")}
        value={query}
        onChange={(event) => searchSessions(event.target.value)}
      />
      <ByAge
        sessions={sessions}
        row={(session) => (
          <Row
            key={session.threadId}
            workspaceId={workspaceId}
            session={session}
            current={session.threadId === threadId}
            ask={setRequest}
          />
        )}
      />
      {found.isSuccess && sessions.length === 0 ? (
        <p className="t3 px-1 text-sm">{t("sessions.none")}</p>
      ) : null}
      {found.isError ? (
        <p role="alert" className="text-sm text-danger">
          {found.error.message}
        </p>
      ) : null}
      <Link
        to="/w/$workspaceId/library"
        params={{ workspaceId }}
        search={{ tab: "sessions" }}
        className="px-1 text-sm text-accent"
      >
        {t("sessions.all")} →
      </Link>
      <RoomDialog
        workspaceId={workspaceId}
        request={request}
        onClose={() => setRequest(undefined)}
      />
    </div>
  );
}
