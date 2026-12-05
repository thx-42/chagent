import { Command } from "cmdk";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAgents } from "../agents/queries.ts";
import { Glyph } from "./glyphs.tsx";
import { PaletteItem } from "./palette-item.tsx";
import type { SearchEntry, SearchKind } from "./search-entries.ts";
import { matchScore } from "./search-match.ts";
import { commandHeld, shortcutLabel } from "./shortcut.ts";
import { useSearchEntries } from "./use-search-entries.ts";
import { useTabs } from "./use-tabs.tsx";

const kinds: readonly SearchKind[] = ["rooms", "agents", "features"];

const groupClass =
  "[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-muted";

/** One entry per open tab, in the tabs' order. */
function openEntries(
  entries: readonly SearchEntry[],
  hrefs: readonly string[],
) {
  return [...new Set(hrefs)].flatMap((href) => {
    const entry = entries.find((candidate) => candidate.href === href);
    return entry === undefined ? [] : [entry];
  });
}

function PaletteHelp() {
  const { t } = useTranslation("shell");
  return (
    <footer className="flex gap-4 border-t border-line bg-bg px-4 py-2 text-xs text-muted">
      <span>
        <kbd>↑</kbd> <kbd>↓</kbd> {t("search.choose")}
      </span>
      <span>
        <kbd>↵</kbd> {t("search.openHere")}
      </span>
      <span>
        <kbd>{shortcutLabel("↵")}</kbd> {t("search.openNew")}
      </span>
    </footer>
  );
}

/** The search itself; mounted while the palette is open, so it starts empty. */
function PaletteSearch({
  inNewTab,
  onClose,
}: {
  inNewTab: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation("shell");
  const commandKey = useRef(false);
  const [query, setQuery] = useState("");
  const tabs = useTabs();
  const entries = useSearchEntries(true);
  const agents = useAgents().data?.agents ?? [];
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  const openHrefs = tabs.state.tabs.map((tab) => tab.href);
  const choose = (entry: SearchEntry) => {
    tabs.open(entry.href, inNewTab || commandKey.current);
    onClose();
  };
  const item = (entry: SearchEntry) => (
    <PaletteItem
      key={entry.id}
      entry={entry}
      agent={agents.find((agent) => agent.id === entry.agentId)}
      query={query}
      isOpen={openHrefs.includes(entry.href)}
      onChoose={choose}
    />
  );
  const groups =
    query === ""
      ? [["open", openEntries(entries, openHrefs)] as const]
      : kinds.map(
          (kind) =>
            [kind, entries.filter((entry) => entry.kind === kind)] as const,
        );
  return (
    <Command
      label={t("search.label")}
      loop
      filter={(value, search) => {
        const entry = byId.get(value);
        return entry === undefined
          ? 0
          : matchScore(entry.crumbs, entry.keywords, search);
      }}
      onKeyDown={(event) => {
        commandKey.current = commandHeld(event);
      }}
      onPointerDown={(event) => {
        commandKey.current = commandHeld(event);
      }}
    >
      <div className="flex items-center gap-3 border-b border-line px-4 py-3 focus-within:shadow-[inset_0_-2px_0_var(--accent)]">
        <Glyph name="search" />
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder={t("search.placeholder")}
          className="min-w-0 flex-1 bg-transparent py-1 text-lg outline-none"
        />
        <kbd>{t("search.escape")}</kbd>
      </div>
      <Command.List className="max-h-[400px] overflow-y-auto p-2">
        <Command.Empty className="p-6 text-center text-muted">
          {t("search.empty", { query })}
        </Command.Empty>
        {groups.map(([group, found]) => (
          <Command.Group
            key={group}
            heading={t(`search.groups.${group}`)}
            className={groupClass}
          >
            {found.map(item)}
          </Command.Group>
        ))}
      </Command.List>
      <PaletteHelp />
    </Command>
  );
}

/**
 * ⌘K: a room, an agent or a feature, shown with where it lives
 * (vision.html, "Onglets et recherche").
 */
export function CommandPalette({
  open,
  inNewTab,
  onClose,
}: {
  open: boolean;
  /** Opened from "+": the choice always goes to a new tab. */
  inNewTab: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation("shell");
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element === null) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Escape already closes a modal dialog
    <dialog
      ref={dialog}
      aria-label={t("search.label")}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="mx-auto mt-[12vh] w-[min(620px,calc(100vw-2rem))] overflow-hidden rounded-md border border-line bg-surface p-0 text-ink shadow-soft backdrop:bg-sunken/70"
    >
      {open ? <PaletteSearch inNewTab={inNewTab} onClose={onClose} /> : null}
    </dialog>
  );
}
