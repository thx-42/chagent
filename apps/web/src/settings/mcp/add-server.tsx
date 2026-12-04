import type { RegistryDraft } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { Card, CardTitle } from "../../ui/card.tsx";
import { CatalogTab } from "./catalog-tab.tsx";
import { CustomTab } from "./custom-tab.tsx";
import { ImportTab } from "./import-tab.tsx";

const tabs = ["catalog", "custom", "import"] as const;
type Tab = (typeof tabs)[number];

/** The mockup's "Ajouter un serveur": catalog, custom or pasted JSON. */
export function AddServer({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("mcp");
  const [tab, setTab] = useState<Tab>("catalog");
  const [draft, setDraft] = useState<RegistryDraft>();
  const id = (name: Tab) => `mcp-${workspaceId}-${name}`;
  return (
    <Card className="flex flex-col gap-4">
      <CardTitle>{t("add.title")}</CardTitle>
      <div role="tablist" aria-label={t("add.title")} className="flex gap-1">
        {tabs.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`${id(name)}-tab`}
            aria-controls={id(name)}
            aria-selected={tab === name}
            onClick={() => setTab(name)}
            className={cn(
              "min-h-[var(--touch)] rounded-sm border px-3 text-sm font-semibold",
              tab === name
                ? "border-accent bg-accent-soft"
                : "border-line hover:bg-sunken",
            )}
          >
            {t(`add.tabs.${name}`)}
          </button>
        ))}
      </div>
      <div role="tabpanel" id={id(tab)} aria-labelledby={`${id(tab)}-tab`}>
        {tab === "catalog" ? (
          <CatalogTab
            workspaceId={workspaceId}
            onDraft={(chosen) => {
              setDraft(chosen);
              setTab("custom");
            }}
          />
        ) : tab === "custom" ? (
          <CustomTab
            key={draft?.name ?? "new"}
            workspaceId={workspaceId}
            draft={draft}
            onAdded={() => setDraft(undefined)}
          />
        ) : (
          <ImportTab workspaceId={workspaceId} />
        )}
      </div>
    </Card>
  );
}
