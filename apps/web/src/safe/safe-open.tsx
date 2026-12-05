import {
  type SafeItemKind,
  type SafeItemSummary,
  type SafeView,
  type SidebarMember,
  safeItemKinds,
} from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSidebar } from "../app-views/queries.ts";
import { cn } from "../lib/cn.ts";
import { Input } from "../ui/input.tsx";
import { ItemForm } from "./item-form.tsx";
import { ItemView } from "./item-view.tsx";
import { useSafeContents } from "./queries.ts";
import { KindMark, useSafeName } from "./safe-labels.tsx";
import { SafesManager } from "./safes-manager.tsx";

type Filter =
  | { by: "all" }
  | { by: "safe"; id: string }
  | { by: "kind"; kind: SafeItemKind }
  | { by: "blocked" };

/** What the right column shows. */
export type Pane =
  | { show: "item"; id: string }
  | { show: "edit"; id: string }
  | { show: "new"; kind: Exclude<SafeItemKind, "passkey"> }
  | { show: "safes" }
  | { show: "nothing" };

function matches(
  item: SafeItemSummary,
  filter: Filter,
  search: string,
): boolean {
  const text =
    `${item.name} ${item.subtitle} ${item.sites.join(" ")}`.toLowerCase();
  if (search && !text.includes(search.toLowerCase())) return false;
  if (filter.by === "safe") return item.safeId === filter.id;
  if (filter.by === "kind") return item.kind === filter.kind;
  if (filter.by === "blocked") return item.blocked > 0;
  return true;
}

function FilterButton(props: {
  on: boolean;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={props.on}
      onClick={props.onClick}
      className={cn(
        "flex min-h-9 items-center justify-between gap-2 rounded-sm border border-transparent px-2 text-left text-sm",
        props.on && "border-accent bg-accent-soft font-bold",
      )}
    >
      {props.label}
      <span className="text-xs text-muted">{props.count}</span>
    </button>
  );
}

function Filters(props: {
  safes: SafeView[];
  items: SafeItemSummary[];
  filter: Filter;
  setFilter: (filter: Filter) => void;
  onManage: () => void;
}) {
  const { t } = useTranslation("safe");
  const safeName = useSafeName();
  const { items, filter, setFilter } = props;
  const heading = "px-2 pt-3 text-xs uppercase tracking-wider text-muted";
  return (
    <nav aria-label={t("open.filters")} className="flex flex-col gap-1">
      <FilterButton
        on={filter.by === "all"}
        label={t("open.all")}
        count={items.length}
        onClick={() => setFilter({ by: "all" })}
      />
      <h2 className={heading}>{t("open.safes")}</h2>
      {props.safes.map((safe) => (
        <FilterButton
          key={safe.id}
          on={filter.by === "safe" && filter.id === safe.id}
          label={safeName(safe)}
          count={safe.itemCount}
          onClick={() => setFilter({ by: "safe", id: safe.id })}
        />
      ))}
      <button
        type="button"
        onClick={props.onManage}
        className="px-2 text-left text-xs text-muted underline"
      >
        {t("open.manage")}
      </button>
      <h2 className={heading}>{t("open.kinds")}</h2>
      {safeItemKinds.map((kind) => (
        <FilterButton
          key={kind}
          on={filter.by === "kind" && filter.kind === kind}
          label={t(`kinds.${kind}`)}
          count={items.filter((item) => item.kind === kind).length}
          onClick={() => setFilter({ by: "kind", kind })}
        />
      ))}
      <h2 className={heading}>{t("open.guard")}</h2>
      <FilterButton
        on={filter.by === "blocked"}
        label={t("open.blocked")}
        count={items.filter((item) => item.blocked > 0).length}
        onClick={() => setFilter({ by: "blocked" })}
      />
    </nav>
  );
}

function ItemRow({
  item,
  on,
  onOpen,
}: {
  item: SafeItemSummary;
  on: boolean;
  onOpen: () => void;
}) {
  const { t } = useTranslation("safe");
  const agents = item.allAgents
    ? t("open.allAgents")
    : t("open.agents", { count: item.agentIds.length });
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-current={on ? "true" : undefined}
      className={cn(
        "grid grid-cols-[32px_1fr_auto] items-center gap-2 rounded-sm border border-line bg-surface p-2 text-left",
        on && "border-accent bg-accent-soft",
      )}
    >
      <KindMark kind={item.kind} />
      <span className="min-w-0">
        <strong className="block truncate">{item.name}</strong>
        <small className="block truncate text-xs text-muted">
          {[item.subtitle, ...item.sites].filter(Boolean).join(" · ")}
        </small>
      </span>
      <span className="rounded-sm border border-current px-1 font-mono text-[10px] text-muted">
        {item.blocked > 0
          ? t("open.blockedBadge", { count: item.blocked })
          : agents}
      </span>
    </button>
  );
}

function NewMenu({
  onPick,
}: {
  onPick: (kind: Exclude<SafeItemKind, "passkey">) => void;
}) {
  const { t } = useTranslation("safe");
  return (
    <div className="flex flex-wrap gap-1">
      {(["login", "secret", "card"] as const).map((kind) => (
        <button
          key={kind}
          type="button"
          onClick={() => onPick(kind)}
          className="rounded-sm border border-accent bg-accent px-2 py-1 text-xs font-bold text-accent-ink"
        >
          {t("open.new", { kind: t(`kinds.${kind}`) })}
        </button>
      ))}
    </div>
  );
}

function PaneView({
  workspaceId,
  pane,
  setPane,
  safes,
  members,
}: {
  workspaceId: string;
  pane: Pane;
  setPane: (pane: Pane) => void;
  safes: SafeView[];
  members: SidebarMember[];
}) {
  const { t } = useTranslation("safe");
  return pane.show === "item" ? (
    <ItemView
      workspaceId={workspaceId}
      itemId={pane.id}
      members={members}
      onEdit={() => setPane({ show: "edit", id: pane.id })}
      onGone={() => setPane({ show: "nothing" })}
    />
  ) : pane.show === "edit" || pane.show === "new" ? (
    <ItemForm
      workspaceId={workspaceId}
      pane={pane}
      safes={safes}
      members={members}
      onDone={(id) => setPane(id ? { show: "item", id } : { show: "nothing" })}
    />
  ) : pane.show === "safes" ? (
    <SafesManager workspaceId={workspaceId} safes={safes} members={members} />
  ) : (
    <p className="text-sm text-muted">{t("open.pick")}</p>
  );
}

/** The open vault: filters, the list, and the selected item (mockup § 3). */
export function SafeOpen({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("safe");
  const contents = useSafeContents(workspaceId, true);
  const sidebar = useSidebar(workspaceId);
  const [filter, setFilter] = useState<Filter>({ by: "all" });
  const [search, setSearch] = useState("");
  const [pane, setPane] = useState<Pane>({ show: "nothing" });
  if (!contents.data) return null;
  const { safes, items } = contents.data;
  const shown = items.filter((item) => matches(item, filter, search));
  const members = sidebar.data?.members ?? [];
  const selected =
    pane.show === "item" || pane.show === "edit" ? pane.id : undefined;
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 overflow-auto md:grid-cols-[220px_minmax(0,1fr)_400px] md:overflow-hidden">
      <div className="flex flex-col gap-2 overflow-auto border-line p-3 md:border-r">
        <Input
          type="search"
          placeholder={t("open.search")}
          aria-label={t("open.search")}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <Filters
          safes={safes}
          items={items}
          filter={filter}
          setFilter={setFilter}
          onManage={() => setPane({ show: "safes" })}
        />
      </div>
      <div className="flex flex-col gap-2 overflow-auto border-line p-3 md:border-r">
        <NewMenu onPick={(kind) => setPane({ show: "new", kind })} />
        {shown.length === 0 ? (
          <p className="text-sm text-muted">{t("open.empty")}</p>
        ) : null}
        {shown.map((item) => (
          <ItemRow
            key={item.id}
            item={item}
            on={item.id === selected}
            onOpen={() => setPane({ show: "item", id: item.id })}
          />
        ))}
      </div>
      <div className="overflow-auto p-3">
        <PaneView
          workspaceId={workspaceId}
          pane={pane}
          setPane={setPane}
          safes={safes}
          members={members}
        />
      </div>
    </div>
  );
}
