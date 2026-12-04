import { type AgentAppearance, catPalette } from "@chagent/shared";
import { useState } from "react";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";
import type { CatKind } from "./cat.ts";
import { CatAvatar } from "./cat-avatar.tsx";
import { type Trait, traitGroups } from "./cat-labels.ts";
import { randomAppearance } from "./random-appearance.ts";

type Change = (appearance: AgentAppearance) => void;
type Look = { seed: string; kind: CatKind; appearance: AgentAppearance };

const pages = [
  { id: "coat", label: "Pelage", traits: ["tone", "pattern"] },
  { id: "face", label: "Visage", traits: ["eyes", "mood"] },
  { id: "wear", label: "Accessoires", traits: ["head", "face", "neck"] },
] as const satisfies { id: string; label: string; traits: Trait[] }[];

type Page = (typeof pages)[number]["id"];

const option =
  "flex flex-col items-center gap-1 rounded-sm border p-1.5 text-xs transition-colors";
const chosen = "border-accent bg-accent-soft font-semibold";
const other = "border-line bg-surface hover:bg-sunken";

/** One colour per swatch, for the coat or for the accessories. */
function Swatches({
  label,
  value,
  color,
  onChange,
}: {
  label: string;
  value: number;
  color: (hue: number) => string;
  onChange: (hue: number) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-semibold">{label}</legend>
      <div className="grid grid-cols-[repeat(11,minmax(0,1fr))] gap-1.5">
        {catPalette.map((entry) => (
          <button
            key={entry.hue}
            type="button"
            title={entry.name}
            aria-label={entry.name}
            aria-pressed={value === entry.hue}
            onClick={() => onChange(entry.hue)}
            className={cn(
              "aspect-square w-full rounded-sm border-2",
              value === entry.hue ? "border-ink" : "border-transparent",
            )}
            style={{ backgroundColor: color(entry.hue) }}
          />
        ))}
      </div>
    </fieldset>
  );
}

/** Each choice drawn on the cat as it is now, wearing that choice. */
function TraitPreviews({
  trait,
  look,
  onChange,
}: {
  trait: Trait;
  look: Look;
  onChange: Change;
}) {
  const group = traitGroups.find((entry) => entry.trait === trait);
  if (group === undefined) return null;
  const names: Record<string, string> = group.names;
  const current = look.appearance[trait];
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-semibold">{group.label}</legend>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(4rem,1fr))] gap-2">
        {group.values.map((value) => {
          const appearance = { ...look.appearance, [trait]: value };
          return (
            <button
              key={value}
              type="button"
              aria-pressed={current === value}
              onClick={() => onChange(appearance)}
              className={cn(option, current === value ? chosen : other)}
            >
              <CatAvatar {...look} appearance={appearance} size={48} still />
              {names[value]}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Dresses a cat: used for one's own and for one's agents. */
export function CatStudio({
  seed,
  kind,
  appearance,
  onChange,
}: Look & { onChange: Change }) {
  const [page, setPage] = useState<Page>("coat");
  const look = { seed, kind, appearance };
  const current = pages.find((entry) => entry.id === page) ?? pages[0];
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end justify-center gap-4 rounded-md border border-line bg-sunken p-4">
        <CatAvatar {...look} size={144} />
        <CatAvatar {...look} size={40} />
        <CatAvatar {...look} size={24} />
      </div>
      <div
        role="tablist"
        aria-label="Apparence"
        className="flex border-b border-line"
      >
        {pages.map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="tab"
            aria-selected={page === entry.id}
            onClick={() => setPage(entry.id)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-semibold",
              page === entry.id
                ? "border-accent text-ink"
                : "border-transparent text-muted hover:text-ink",
            )}
          >
            {entry.label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="flex flex-col gap-4">
        {page === "coat" ? (
          <Swatches
            label="Couleur"
            value={appearance.hue}
            color={(hue) => `oklch(.72 .14 ${hue})`}
            onChange={(hue) => onChange({ ...appearance, hue })}
          />
        ) : null}
        {current.traits.map((trait) => (
          <TraitPreviews
            key={trait}
            trait={trait}
            look={look}
            onChange={onChange}
          />
        ))}
        {page === "wear" ? (
          <Swatches
            label="Couleur des accessoires"
            value={appearance.accent}
            color={(hue) => `oklch(.62 .18 ${hue})`}
            onChange={(accent) => onChange({ ...appearance, accent })}
          />
        ) : null}
      </div>
      <Button
        type="button"
        variant="secondary"
        onClick={() => onChange(randomAppearance())}
        className="self-start"
      >
        Au hasard
      </Button>
    </div>
  );
}
