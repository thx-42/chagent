import { Link } from "@tanstack/react-router";
import { cn } from "../lib/cn.ts";
import { type SettingsSection, settingsSections } from "./settings-sections.ts";

const groups = [...new Set(settingsSections.map((entry) => entry.group))];

/** The settings' sections, in the column that usually lists rooms. */
export function SettingsSidebar({
  section,
}: {
  section: SettingsSection | undefined;
}) {
  return (
    <nav aria-label="Paramètres" className="flex flex-col bg-bg">
      <header className="border-b border-line p-4">
        <h2 className="text-lg font-bold">Paramètres</h2>
      </header>
      {groups.map((group) => (
        <div key={group} className="flex flex-col gap-1 p-2">
          <h3 className="px-3 pt-2 text-xs font-semibold uppercase text-muted">
            {group}
          </h3>
          {settingsSections
            .filter((entry) => entry.group === group)
            .map((entry) => (
              <Link
                key={entry.id}
                to="/moi"
                search={{ section: entry.id }}
                aria-current={entry.id === section ? "page" : undefined}
                className={cn(
                  "flex flex-col rounded-sm px-3 py-2 text-sm",
                  entry.id === section
                    ? "bg-accent-soft text-ink"
                    : "text-muted hover:bg-sunken hover:text-ink",
                )}
              >
                <span className="font-semibold">{entry.label}</span>
                <span className="text-xs text-muted">{entry.hint}</span>
              </Link>
            ))}
        </div>
      ))}
    </nav>
  );
}
