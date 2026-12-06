import * as Menu from "@radix-ui/react-dropdown-menu";
import { useId } from "react";
import { cn } from "../lib/cn.ts";
import { Face } from "./face.tsx";
import type { Pickable } from "./pickable.ts";

const rowClass =
  "flex min-h-[var(--touch)] w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1 outline-none data-[disabled]:cursor-default data-[disabled]:opacity-50 data-[highlighted]:bg-sunken data-[state=checked]:bg-accent-soft";

type Props = {
  label: string;
  /** The chosen id; empty when nobody is. */
  value: string;
  options: readonly Pickable[];
  onChange: (id: string) => void;
  /** What to show when nobody is chosen. */
  placeholder: string;
  /** Lets the choice be taken back, by picking the placeholder. */
  clearable?: boolean;
  disabled?: boolean;
  hideLabel?: boolean;
};

function Current({ one, empty }: { one: Pickable | undefined; empty: string }) {
  if (one) return <Face one={one} />;
  return <span className="flex-1 text-left text-sm text-muted">{empty}</span>;
}

/**
 * Picks one member. The list is not portalled: it must stay inside the modal
 * dialogs that use it.
 */
export function AgentSelect(props: Props) {
  const { label, value, options, onChange, placeholder } = props;
  const id = useId();
  const chosen = options.find((one) => one.id === value);
  return (
    <div className="relative flex min-w-0 flex-col gap-1">
      <span
        id={id}
        className={cn("text-sm font-semibold", props.hideLabel && "sr-only")}
      >
        {label}
      </span>
      <Menu.Root modal={false}>
        <Menu.Trigger
          disabled={props.disabled}
          aria-label={`${label} : ${chosen?.displayName ?? placeholder}`}
          className="flex min-h-12 w-full items-center gap-2 rounded-md border border-line bg-sunken px-2 py-1 text-ink hover:border-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60"
        >
          <Current one={chosen} empty={placeholder} />
          <span aria-hidden="true" className="px-1 text-muted">
            ▾
          </span>
        </Menu.Trigger>
        <Menu.Content
          align="start"
          sideOffset={4}
          className="z-30 max-h-64 w-[var(--radix-dropdown-menu-trigger-width)] min-w-56 overflow-y-auto rounded-md border border-line bg-surface p-1 text-ink shadow-[var(--shadow-soft)]"
        >
          <Menu.RadioGroup value={value} onValueChange={onChange}>
            {props.clearable ? (
              <Menu.RadioItem value="" className={rowClass}>
                <span className="text-sm text-muted">{placeholder}</span>
              </Menu.RadioItem>
            ) : null}
            {options.map((one) => (
              <Menu.RadioItem
                key={one.id}
                value={one.id}
                disabled={one.disabled === true}
                className={rowClass}
              >
                <Face one={one} />
                <Menu.ItemIndicator className="text-accent">
                  ✓
                </Menu.ItemIndicator>
              </Menu.RadioItem>
            ))}
          </Menu.RadioGroup>
        </Menu.Content>
      </Menu.Root>
    </div>
  );
}
