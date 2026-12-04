import type { ChoicesCard } from "@chagent/shared";

function toggled(picked: string[], option: string, multiple: boolean) {
  if (picked.includes(option)) return picked.filter((item) => item !== option);
  return multiple ? [...picked, option] : [option];
}

/** The answers on offer, docked on the input that also takes a free reply. */
export function ChoicePicker({
  card,
  picked,
  onPick,
}: {
  card: ChoicesCard;
  picked: string[];
  onPick: (picked: string[]) => void;
}) {
  return (
    <fieldset className="mb-1 flex max-h-40 flex-wrap gap-2 overflow-y-auto">
      <legend className="sr-only">{card.question}</legend>
      {card.options.map((option) => (
        <label
          key={option}
          className="flex min-h-[var(--touch)] cursor-pointer items-center gap-2 rounded-md border border-line bg-surface px-3 text-sm font-semibold has-checked:border-accent has-checked:bg-accent-soft md:min-h-9"
        >
          <input
            type={card.multiple ? "checkbox" : "radio"}
            checked={picked.includes(option)}
            onChange={() => onPick(toggled(picked, option, card.multiple))}
            className="accent-accent"
          />
          {option}
        </label>
      ))}
    </fieldset>
  );
}

/** What gets sent: the ticked answers, then whatever was typed. */
export function replyBody(picked: string[], text: string): string {
  return [picked.join(", "), text.trim()].filter(Boolean).join("\n\n");
}
