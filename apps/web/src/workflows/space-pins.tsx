import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useTranslation } from "react-i18next";
import { toggleSpace, useHiddenSpaces } from "./hidden-spaces.ts";
import { SpaceIcon, type SpaceKey } from "./space-icon.tsx";

/** A pixel pin, 12×12: filled when the space shows. */
const pin = "M9 4h6l-1 5 3 3H7l3-3zM12 12v8";

/** « ⋯ » beside « Spaces »: pin each space to the sidebar, or hide it. */
export function SpacePins({ keys }: { keys: readonly SpaceKey[] }) {
  const { t } = useTranslation("rooms");
  const hidden = useHiddenSpaces();
  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        aria-label={t("spaces.pins")}
        title={t("spaces.pins")}
        className="grid size-6 place-items-center rounded-sm text-muted hover:bg-sunken hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        ⋯
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={4}
          className="z-30 min-w-56 rounded-md border border-line bg-surface p-1 text-ink shadow-md"
        >
          <DropdownMenu.Label className="px-3 py-1.5 text-xs text-muted">
            {t("spaces.pinsHint")}
          </DropdownMenu.Label>
          {keys.map((key) => {
            const shown = !hidden.includes(key);
            return (
              <DropdownMenu.CheckboxItem
                key={key}
                checked={shown}
                // Stays open: several spaces are often pinned in a row.
                onSelect={(event) => {
                  event.preventDefault();
                  toggleSpace(key);
                }}
                className="flex cursor-pointer select-none items-center gap-2 rounded-sm px-3 py-1.5 text-sm outline-none data-[highlighted]:bg-sunken"
              >
                <SpaceIcon space={key} />
                <span className="flex-1">{t(`spaces.${key}`)}</span>
                <svg
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  fill={shown ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth={1.7}
                  strokeLinejoin="round"
                  className={`size-3.5 flex-none ${shown ? "text-accent" : "text-ink-3"}`}
                >
                  <path d={pin} />
                </svg>
                <span className="sr-only">
                  {shown ? t("spaces.pinned") : t("spaces.hidden")}
                </span>
              </DropdownMenu.CheckboxItem>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
