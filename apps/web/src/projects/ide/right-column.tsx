import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSidebar } from "../../app-views/queries.ts";
import {
  ComposerInboxContext,
  createComposerInbox,
} from "../../chat/composer-inbox.ts";
import { Conversation } from "../../chat/conversation.tsx";
import { cn } from "../../lib/cn.ts";
import { errorText } from "../../settings/errors.ts";
import { useProjectAgentRights, useProjectThread } from "../agent-queries.ts";
import { BrowserView } from "./browser-panel.tsx";
import { Icon, paths } from "./icons.tsx";
import { presentInProject } from "./project-present.ts";

type Ids = { workspaceId: string; projectId: string };

/** What the right column shows (Code-agent): the conversation or the browser. */
export type RightTab = "conversation" | "browser";

/** The project's conversation (D-141), the agents without a right left out. */
function ProjectConversation({
  workspaceId,
  projectId,
  title,
}: Ids & { title: string }) {
  const thread = useProjectThread(workspaceId, projectId);
  const members = useSidebar(workspaceId).data?.members;
  const rights = useProjectAgentRights(workspaceId, projectId).data;
  if (thread.isError) {
    return (
      <p role="alert" className="p-4 text-danger text-sm">
        {errorText(thread.error)}
      </p>
    );
  }
  if (thread.data === undefined || members === undefined) return null;
  return (
    <Conversation
      headless
      workspaceId={workspaceId}
      threadId={thread.data.threadId}
      title={title}
      members={members}
      present={presentInProject(members, rights)}
    />
  );
}

const tabs = [
  { tab: "conversation", icon: paths.chat, label: "ide.side.conversation" },
  { tab: "browser", icon: paths.browser, label: "ide.browser.title" },
] as const satisfies readonly { tab: RightTab; icon: string; label: string }[];

/** The right column of the IDE: Conversation / Navigateur tabs, as Code-agent. */
function RightColumn(
  props: Ids & {
    title: string;
    tab: RightTab;
    /** The browser needs the project on. */
    running: boolean;
    onTab: (tab: RightTab) => void;
    onClose: () => void;
  },
) {
  const { t } = useTranslation("projects");
  const shown = props.running ? tabs : tabs.slice(0, 1);
  const tab = props.running ? props.tab : "conversation";
  // The preview mounts on its first showing, then stays mounted so the page
  // keeps its state when the conversation comes back.
  const [browserSeen, setBrowserSeen] = useState(false);
  const [inbox] = useState(createComposerInbox);
  if (tab === "browser" && !browserSeen) setBrowserSeen(true);
  return (
    <aside
      className={cn(
        "flex flex-none flex-col border-l border-line bg-panel",
        tab === "browser" ? "w-[560px]" : "w-[360px]",
      )}
    >
      <div className="flex h-11 flex-none items-center gap-2 border-b border-line px-3">
        <div className="seg" role="tablist">
          {shown.map((entry) => (
            <button
              key={entry.tab}
              type="button"
              role="tab"
              aria-selected={tab === entry.tab}
              className={cn("gap-1.5", tab === entry.tab && "on")}
              onClick={() => props.onTab(entry.tab)}
            >
              <Icon d={entry.icon} size={14} />
              {t(entry.label)}
            </button>
          ))}
        </div>
        <span className="flex-1" />
        <button
          type="button"
          className="icon-btn size-7"
          aria-label={t("ide.side.close")}
          onClick={props.onClose}
        >
          <Icon d={paths.close} size={16} />
        </button>
      </div>
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col",
          tab !== "conversation" && "hidden",
        )}
      >
        <ComposerInboxContext.Provider value={inbox}>
          <ProjectConversation {...props} />
        </ComposerInboxContext.Provider>
      </div>
      {props.running && browserSeen ? (
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col",
            tab !== "browser" && "hidden",
          )}
        >
          <BrowserView
            workspaceId={props.workspaceId}
            projectId={props.projectId}
            onElement={(text, label) => {
              inbox.attach({ label, text });
              props.onTab("conversation");
            }}
          />
        </div>
      ) : null}
    </aside>
  );
}

/** The column once hidden: a strip at the edge where it was, to bring it back. */
function ClosedColumn({ onOpen }: { onOpen: () => void }) {
  const { t } = useTranslation("projects");
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-9 flex-none flex-col items-center gap-2 border-l border-line bg-panel pt-3 text-[13px] text-ink-3 hover:bg-raised hover:text-ink-2"
    >
      <Icon d={paths.chat} size={16} />
      <span className="[writing-mode:vertical-rl]">
        {t("ide.side.conversation")}
      </span>
    </button>
  );
}

/** The right column, or the strip that brings it back once hidden. */
export function SideColumn({
  side,
  onSide,
  ...props
}: Ids & {
  title: string;
  side: RightTab | null;
  running: boolean;
  onSide: (side: RightTab | null) => void;
}) {
  if (side === null) {
    return <ClosedColumn onOpen={() => onSide("conversation")} />;
  }
  return (
    <RightColumn
      {...props}
      tab={side}
      onTab={onSide}
      onClose={() => onSide(null)}
    />
  );
}
