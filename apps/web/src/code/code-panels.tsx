import { useState } from "react";
import {
  Group,
  Panel,
  Separator,
  useDefaultLayout,
  type usePanelRef,
} from "react-resizable-panels";
import {
  ComposerInboxContext,
  createComposerInbox,
} from "../chat/composer-inbox.ts";
import { cn } from "../lib/cn.ts";
import { CodeMain } from "./code-main.tsx";
import { SessionInbox } from "./session-inbox.tsx";
import { SessionPanels } from "./session-panels.tsx";
import type { CodeNav, Target } from "./target.ts";

const handle =
  "w-px flex-none bg-line transition-colors hover:bg-accent data-[separator=active]:bg-accent";

export type PanelRefs = {
  inbox: ReturnType<typeof usePanelRef>;
  side: ReturnType<typeof usePanelRef>;
};

/**
 * The resizable columns; the layout is kept between visits. The right one only
 * exists beside a conversation: lists and figures take its room.
 */
export function CodePanels({
  workspaceId,
  target,
  refs,
  nav,
}: {
  workspaceId: string;
  target: Target | undefined;
  refs: PanelRefs;
  nav: CodeNav;
}) {
  const [inbox] = useState(createComposerInbox);
  const beside =
    target?.view === "chat" || target?.view === "session" ? target : undefined;
  const layout = useDefaultLayout({
    id: "felis-code-space",
    panelIds: beside ? ["inbox", "session", "side"] : ["inbox", "session"],
    storage: localStorage,
  });
  return (
    <ComposerInboxContext.Provider value={inbox}>
      <Group
        key={beside ? "beside" : "alone"}
        orientation="horizontal"
        defaultLayout={layout.defaultLayout}
        onLayoutChanged={layout.onLayoutChanged}
        className="min-h-0 flex-1"
      >
        <Panel
          id="inbox"
          panelRef={refs.inbox}
          defaultSize="20"
          minSize="14"
          maxSize="35"
          collapsible
          collapsedSize="0"
        >
          <SessionInbox workspaceId={workspaceId} target={target} {...nav} />
        </Panel>
        <Separator className={cn(handle)} />
        <Panel id="session" minSize="25">
          <CodeMain workspaceId={workspaceId} target={target} nav={nav} />
        </Panel>
        {beside ? <Separator className={cn(handle)} /> : null}
        {beside ? (
          <Panel
            id="side"
            panelRef={refs.side}
            defaultSize="38"
            minSize="20"
            maxSize="65"
            collapsible
            collapsedSize="0"
          >
            <SessionPanels
              key={beside.session?.id ?? beside.project.id}
              workspaceId={workspaceId}
              projectId={beside.project.id}
              session={beside.session}
              running={beside.project.state === "running"}
              onElement={(text, label) => inbox.attach({ label, text })}
            />
          </Panel>
        ) : null}
      </Group>
    </ComposerInboxContext.Provider>
  );
}
