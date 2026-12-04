import { z } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { cn } from "../lib/cn.ts";
import { useAgent } from "./queries.ts";

export const agentTabs = [
  { id: "profil", label: "Profil", hint: "Nom, rôle, description" },
  { id: "modele", label: "Modèle", hint: "Fournisseur, modèle, effort" },
  { id: "instructions", label: "Instructions", hint: "Son fichier .md" },
  { id: "apparence", label: "Apparence", hint: "Son chat, en grand" },
  { id: "ordinateur", label: "Ordinateur", hint: "Écran et permissions" },
] as const;

export const agentTabSchema = z.enum(agentTabs.map((tab) => tab.id));
export type AgentTab = z.infer<typeof agentTabSchema>;

/** The page's search: which tab is open. */
export const agentSearchSchema = z.object({
  onglet: agentTabSchema.optional().catch(undefined),
});

function TabLink({
  agentId,
  tab,
  active,
  compact = false,
}: {
  agentId: string;
  tab: (typeof agentTabs)[number];
  active: boolean;
  compact?: boolean;
}) {
  return (
    <Link
      to="/agents/$agentId"
      params={{ agentId }}
      search={{ onglet: tab.id }}
      aria-current={active ? "page" : undefined}
      className={cn(
        "rounded-sm px-3 text-sm",
        compact ? "py-2 font-semibold" : "flex flex-col py-2",
        active
          ? "bg-accent-soft text-ink"
          : "text-muted hover:bg-sunken hover:text-ink",
      )}
    >
      <span className="font-semibold">{tab.label}</span>
      {compact ? null : <span className="text-xs text-muted">{tab.hint}</span>}
    </Link>
  );
}

/** The settings' tabs, in the column that usually lists rooms. */
export function AgentSettingsSidebar({
  agentId,
  tab,
}: {
  agentId: string;
  tab: AgentTab;
}) {
  const header = useAgent(agentId).data?.file.header;
  return (
    <nav aria-label="Paramètres de l’agent" className="flex flex-col bg-bg">
      <header className="flex items-center gap-2 border-b border-line p-4">
        {header === undefined ? null : (
          <CatAvatar
            seed={header.handle}
            kind="agent"
            appearance={header.appearance}
            size={32}
          />
        )}
        <div className="min-w-0">
          <h2 className="truncate text-lg font-bold">
            {header?.name ?? "Agent"}
          </h2>
          <p className="text-xs text-muted">Paramètres</p>
        </div>
      </header>
      <div className="flex flex-col gap-1 p-2">
        {agentTabs.map((entry) => (
          <TabLink
            key={entry.id}
            agentId={agentId}
            tab={entry}
            active={entry.id === tab}
          />
        ))}
      </div>
    </nav>
  );
}

/** The same tabs across the top, where the column is hidden (phone). */
export function AgentTabStrip({
  agentId,
  tab,
}: {
  agentId: string;
  tab: AgentTab;
}) {
  return (
    <nav
      aria-label="Onglets"
      className="flex gap-1 overflow-x-auto border-b border-line pb-2 md:hidden"
    >
      {agentTabs.map((entry) => (
        <TabLink
          key={entry.id}
          agentId={agentId}
          tab={entry}
          active={entry.id === tab}
          compact
        />
      ))}
    </nav>
  );
}
