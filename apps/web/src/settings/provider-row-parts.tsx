import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { ButtonMenu, type MenuEntry } from "../app-views/menu.tsx";
import { i18n } from "../i18n/i18n.ts";
import { cn } from "../lib/cn.ts";
import { BrandLogo } from "../models/brand-logo.tsx";
import { providerBrand } from "../models/provider-brand.ts";
import type { ProviderRow as RowData } from "./provider-rows.ts";
import { CapCell, ProviderLimitsForm, UsageCell } from "./provider-usage.tsx";
import { useRemoveProvider } from "./subscription-queries.ts";

/** The columns of the providers' table, header and rows alike. */
export const providerGrid =
  "grid grid-cols-[250px_130px_minmax(0,1fr)_150px] items-center gap-x-3.5 px-3.5";

/** "Connected · ChatGPT Plus", as in the mockup. */
export function planLabel(preset: string, plan: string | null): string {
  if (!plan) return i18n.t("settings:providerCard.connected");
  const name = plan.charAt(0).toUpperCase() + plan.slice(1);
  return i18n.t("settings:providerCard.connectedWithPlan", {
    plan: preset === "chatgpt" ? `ChatGPT ${name}` : name,
  });
}

export type RowProps = { workspaceId: string; row: RowData; canEdit: boolean };

export function Frame({
  row,
  subtitle,
  actions,
  details,
}: {
  row: RowData;
  subtitle: ReactNode;
  actions: ReactNode;
  details: ReactNode[];
}) {
  const { brand, label } = providerBrand(row.provider.preset);
  const named = [row.provider.preset, label].includes(row.provider.name);
  const shown = details.filter((detail) => detail !== null && detail !== false);
  return (
    <div className="group mx-1 rounded-[10px] hover:bg-hover">
      <div className={cn(providerGrid, "min-h-[58px]")}>
        <span className="flex min-w-0 items-center gap-3">
          {brand === null ? null : (
            <span className="grid size-7 flex-none place-items-center rounded-sm bg-raised">
              <BrandLogo brand={brand} />
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate font-medium">
              {label}
              {named ? null : (
                <span className="t3 ml-2 text-xs font-normal">
                  {row.provider.name}
                </span>
              )}
            </span>
            <span className="t3 flex items-center gap-1.5 truncate text-xs">
              {subtitle}
            </span>
          </span>
        </span>
        <CapCell figures={row.figures} />
        <UsageCell figures={row.figures} />
        <span className="flex items-center justify-end gap-1.5">{actions}</span>
      </div>
      {shown.length === 0 ? null : (
        <div className="flex flex-col gap-3 pr-3.5 pb-3.5 pl-[54px]">
          {shown}
        </div>
      )}
    </div>
  );
}

export function MoreMenu({
  name,
  entries,
}: {
  name: string;
  entries: MenuEntry[];
}) {
  const { t } = useTranslation("settings");
  return (
    <ButtonMenu
      label={t("providerCard.actions", { name })}
      entries={entries}
      className="icon-btn size-7 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M5 12h.01M12 12h.01M19 12h.01" />
      </svg>
    </ButtonMenu>
  );
}

/** The cap and prices, changed in place under the row by an owner. */
export function useLimits({ workspaceId, row, canEdit }: RowProps) {
  const { t } = useTranslation("settings");
  const [editing, setEditing] = useState(false);
  const { usage } = row;
  if (!canEdit || usage === null) return { entries: [], form: null };
  const entry = {
    label: t("providerUsage.edit"),
    onSelect: () => setEditing(true),
  };
  return {
    entries: [entry],
    form: editing ? (
      <ProviderLimitsForm
        key="limits"
        workspaceId={workspaceId}
        usage={usage}
        subscription={providerBrand(row.provider.preset).subscription}
        onDone={() => setEditing(false)}
      />
    ) : null,
  };
}

export function useRemove(
  props: RowProps,
  what: string,
  onError: (e: unknown) => void,
) {
  const { provider } = props.row;
  const { t } = useTranslation("settings");
  const remove = useRemoveProvider(props.workspaceId, provider.id);
  return {
    label: t("providerCard.delete"),
    danger: true,
    onSelect: () => {
      const question = t("providerCard.removeConfirm", {
        name: providerBrand(provider.preset).label,
        what,
      });
      if (window.confirm(question)) remove.mutateAsync().catch(onError);
    },
  };
}
