import type { AgentAppearance } from "@chagent/shared";
import { useId } from "react";
import { Button } from "../ui/button.tsx";
import type { CatKind } from "./cat.ts";
import { CatAvatar } from "./cat-avatar.tsx";
import { traitGroups } from "./cat-labels.ts";
import { randomAppearance } from "./random-appearance.ts";

type Change = (appearance: AgentAppearance) => void;

function HueSlider({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm font-semibold">
      <span>
        {label} <span className="font-normal text-muted">{value}°</span>
      </span>
      <input
        id={id}
        type="range"
        min={0}
        max={359}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="min-h-[var(--touch)] w-full accent-accent md:min-h-0"
      />
    </label>
  );
}

function TraitPicker({
  group,
  appearance,
  onChange,
}: {
  group: (typeof traitGroups)[number];
  appearance: AgentAppearance;
  onChange: Change;
}) {
  const names: Record<string, string> = group.names;
  return (
    <fieldset className="flex flex-col gap-1">
      <legend className="mb-1 text-sm font-semibold">{group.label}</legend>
      <div className="flex flex-wrap gap-2">
        {group.values.map((value) => (
          <Button
            key={value}
            type="button"
            variant={
              appearance[group.trait] === value ? "primary" : "secondary"
            }
            aria-pressed={appearance[group.trait] === value}
            onClick={() => onChange({ ...appearance, [group.trait]: value })}
            className="h-auto px-3 py-1 text-xs"
          >
            {names[value]}
          </Button>
        ))}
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
}: {
  seed: string;
  kind: CatKind;
  appearance: AgentAppearance;
  onChange: Change;
}) {
  const preview = { seed, kind, appearance };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end justify-center gap-4 rounded-md border border-line bg-sunken p-4">
        <CatAvatar {...preview} size={144} />
        <CatAvatar {...preview} size={40} />
        <CatAvatar {...preview} size={24} />
      </div>
      <HueSlider
        label="Couleur"
        value={appearance.hue}
        onChange={(hue) => onChange({ ...appearance, hue })}
      />
      {traitGroups.map((group) => (
        <TraitPicker
          key={group.trait}
          group={group}
          appearance={appearance}
          onChange={onChange}
        />
      ))}
      <HueSlider
        label="Couleur des accessoires"
        value={appearance.accent}
        onChange={(accent) => onChange({ ...appearance, accent })}
      />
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
