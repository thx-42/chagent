import * as ContextMenu from "@radix-ui/react-context-menu";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import type { ComponentType, ReactElement, ReactNode } from "react";
import { cn } from "../lib/cn.ts";

export type MenuEntry =
  | {
      label: string;
      onSelect: () => void;
      disabled?: boolean;
      danger?: boolean;
    }
  | { label: string; entries: MenuEntry[] };

type Slot = ComponentType<{ children?: ReactNode; className?: string }>;

/** The parts the dropdown and the context menu have in common. */
type Kit = {
  Item: ComponentType<{
    children?: ReactNode;
    className?: string;
    disabled?: boolean;
    onSelect?: () => void;
  }>;
  Sub: ComponentType<{ children?: ReactNode }>;
  SubTrigger: Slot;
  SubContent: Slot;
  Portal: ComponentType<{ children?: ReactNode }>;
};

const contentClass =
  "z-30 min-w-52 rounded-md border border-line bg-surface p-1 text-ink shadow-md";
const itemClass =
  "flex cursor-pointer select-none items-center justify-between gap-3 rounded-sm px-3 py-2 text-sm outline-none data-[highlighted]:bg-sunken data-[disabled]:cursor-default data-[disabled]:text-muted";

function Entries({ kit, entries }: { kit: Kit; entries: MenuEntry[] }) {
  return entries.map((entry) =>
    "entries" in entry ? (
      <kit.Sub key={entry.label}>
        <kit.SubTrigger className={itemClass}>
          {entry.label}
          <span aria-hidden="true">›</span>
        </kit.SubTrigger>
        <kit.Portal>
          <kit.SubContent className={contentClass}>
            <Entries kit={kit} entries={entry.entries} />
          </kit.SubContent>
        </kit.Portal>
      </kit.Sub>
    ) : (
      <kit.Item
        key={entry.label}
        className={cn(itemClass, entry.danger && "text-danger")}
        disabled={entry.disabled ?? false}
        onSelect={entry.onSelect}
      >
        {entry.label}
      </kit.Item>
    ),
  );
}

/** A button that opens a menu. */
export function ButtonMenu({
  label,
  entries,
  className,
  children,
}: {
  label: string;
  entries: MenuEntry[];
  className: string;
  children: ReactNode;
}) {
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={label}
        title={label}
        className={className}
      >
        {children}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={4}
          className={contentClass}
        >
          <Entries kit={DropdownMenu} entries={entries} />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** The same menu on a right click (or a long press) on its child. */
export function RightClickMenu({
  entries,
  children,
}: {
  entries: MenuEntry[];
  children: ReactElement;
}) {
  return (
    <ContextMenu.Root modal={false}>
      <ContextMenu.Trigger asChild>{children}</ContextMenu.Trigger>
      <ContextMenu.Portal>
        <ContextMenu.Content className={contentClass}>
          <Entries kit={ContextMenu} entries={entries} />
        </ContextMenu.Content>
      </ContextMenu.Portal>
    </ContextMenu.Root>
  );
}
