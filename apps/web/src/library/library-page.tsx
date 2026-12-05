import { z } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { MemoryTab } from "../memory/memory-tab.tsx";
import { NotesTab } from "./notes-tab.tsx";
import { SkillsTab } from "./skills-tab.tsx";

const tabs = ["notes", "memory", "skills"] as const;
export type LibraryTab = (typeof tabs)[number];

/** `tab`: notes, memory or skills; `note`/`skill`: what is open. */
export const librarySearchSchema = z.object({
  tab: z.enum(tabs).optional().catch(undefined),
  note: z.string().optional().catch(undefined),
  skill: z.string().optional().catch(undefined),
});

function TabLink({
  workspaceId,
  tab,
  current,
}: {
  workspaceId: string;
  tab: LibraryTab;
  current: boolean;
}) {
  const { t } = useTranslation("rooms");
  return (
    <Link
      to="/w/$workspaceId/library"
      params={{ workspaceId }}
      search={{ tab }}
      aria-current={current ? "page" : undefined}
      className={cn(
        "-mb-px rounded-t-sm border border-transparent px-4 py-2 text-sm no-underline",
        current && "border-line border-b-0 bg-surface font-semibold",
      )}
    >
      {t(`library.tabs.${tab}`)}
    </Link>
  );
}

/** The second brain: notes, the agents' memory and the skills (D-092). */
export function LibraryPage({
  workspaceId,
  tab,
  note,
  skill,
}: {
  workspaceId: string;
  tab: LibraryTab;
  note: string | undefined;
  skill: string | undefined;
}) {
  const { t } = useTranslation("rooms");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none flex-wrap items-end gap-4 border-b border-line bg-bg px-4 pt-3">
        <h1 className="mr-2 pb-2 text-xl font-bold">{t("library.title")}</h1>
        <nav
          aria-label={t("library.tabsLabel")}
          className="flex items-end gap-1"
        >
          {tabs.map((entry) => (
            <TabLink
              key={entry}
              workspaceId={workspaceId}
              tab={entry}
              current={entry === tab}
            />
          ))}
        </nav>
      </header>
      {tab === "memory" ? (
        <MemoryTab workspaceId={workspaceId} />
      ) : tab === "skills" ? (
        <SkillsTab workspaceId={workspaceId} skill={skill} />
      ) : (
        <NotesTab workspaceId={workspaceId} note={note} />
      )}
    </div>
  );
}
