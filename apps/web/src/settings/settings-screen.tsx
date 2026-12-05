import { Link, useRouter, useSearch } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { useMe } from "../onboarding/queries.ts";
import { AccountPage } from "./account-page.tsx";
import { CatPage } from "./cat-page.tsx";
import { ComputersPage } from "./computers-page.tsx";
import { McpPage } from "./mcp/mcp-page.tsx";
import { ProvidersPage } from "./providers-page.tsx";
import { pageBeforeSettings } from "./return-to.ts";
import { SensorsPage } from "./sensors-page.tsx";
import { type SettingsSection, settingsSections } from "./settings-sections.ts";
import { SkillsPage } from "./skills-page.tsx";

const groups = [...new Set(settingsSections.map((entry) => entry.group))];

function SettingsNav({ current }: { current: SettingsSection }) {
  const { t } = useTranslation("settings");
  return (
    <nav
      aria-label={t("screen.navLabel")}
      className="flex gap-1 overflow-x-auto border-b border-line bg-bg p-2 md:flex-col md:overflow-y-auto md:border-r md:border-b-0 md:p-4"
    >
      {groups.map((group) => (
        <div key={group} className="flex gap-1 md:mb-3 md:flex-col">
          <h2 className="hidden px-2 pb-1 text-xs font-semibold uppercase text-muted md:block">
            {t(`groups.${group}`)}
          </h2>
          {settingsSections
            .filter((entry) => entry.group === group)
            .map((entry) => (
              <Link
                key={entry.id}
                to="/settings"
                search={{ section: entry.id }}
                // Sections do not stack in history: closing goes back out.
                replace
                aria-current={entry.id === current ? "page" : undefined}
                className={cn(
                  "whitespace-nowrap rounded-sm border px-2 py-1 text-sm font-semibold",
                  entry.id === current
                    ? "border-accent bg-accent-soft"
                    : "border-transparent hover:bg-sunken",
                )}
              >
                {t(`sections.${entry.id}`)}
              </Link>
            ))}
        </div>
      ))}
    </nav>
  );
}

/** The mockup's settings: their own full screen, closed with "Close" or Escape. */
export function SettingsScreen() {
  const { t } = useTranslation("settings");
  const { section = "profile" } = useSearch({ from: "/app/settings" });
  const me = useMe();
  const router = useRouter();
  // History is not trusted: a refused leave can leave it pointing here.
  const close = () => router.history.push(pageBeforeSettings());
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // Escape in a dialog (the search) closes the dialog, not the settings.
      const inDialog =
        event.target instanceof Element && event.target.closest("dialog");
      if (event.key === "Escape" && !inDialog) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });
  const group = settingsSections.find((entry) => entry.id === section)?.group;
  const workspace = me.data?.workspaces[0]?.name;
  return (
    <div className="flex min-h-0 flex-1 flex-col bg-bg text-ink md:grid md:grid-cols-[15rem_minmax(0,1fr)]">
      <SettingsNav current={section} />
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-surface">
        <header className="relative isolate flex min-h-[84px] flex-none items-center justify-between gap-3 overflow-hidden border-b border-line bg-accent-soft px-6 py-4 before:absolute before:inset-0 before:-z-10 before:bg-accent before:opacity-25 before:content-[''] before:[mask:var(--dither-25)_0_0/8px_8px]">
          <div>
            <small className="text-xs">
              {group === "workspace"
                ? (workspace ?? t("groups.workspace"))
                : t("groups.account")}
            </small>
            <h1 className="text-2xl font-semibold">{t("screen.title")}</h1>
          </div>
          <div className="flex items-center gap-2">
            {me.data ? (
              <span className="rounded-sm border border-line bg-surface px-2 py-0.5 text-xs">
                {me.data.user.displayName}
              </span>
            ) : null}
            <button
              type="button"
              onClick={close}
              aria-label={t("screen.closeLabel")}
              title={t("screen.closeTitle")}
              className="grid size-[var(--touch)] place-items-center rounded-sm text-xl hover:bg-surface"
            >
              ×
            </button>
          </div>
        </header>
        <div className="flex flex-1 flex-col p-6 lg:p-10">
          {section === "providers" ? (
            <ProvidersPage />
          ) : section === "skills" ? (
            <SkillsPage />
          ) : section === "computers" ? (
            <ComputersPage />
          ) : section === "mcp" ? (
            <McpPage />
          ) : section === "sensors" ? (
            <SensorsPage />
          ) : section === "chat" ? (
            <CatPage />
          ) : (
            <AccountPage section={section} />
          )}
        </div>
      </div>
    </div>
  );
}
