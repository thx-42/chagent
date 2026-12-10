import type {
  AgentAppearance,
  ChoicesCard,
  Mentions,
  SidebarMember,
} from "@felis/shared";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { cn } from "../lib/cn.ts";
import { Button } from "../ui/button.tsx";
import { OwnCat } from "./cat-answer.tsx";
import { mentionsOf } from "./use-draft.ts";

function toggled(picked: string[], option: string, multiple: boolean) {
  if (picked.includes(option)) return picked.filter((item) => item !== option);
  return multiple ? [...picked, option] : [option];
}

/** The answers on offer; each drawn as a cat when the question is about looks. */
function Options({
  card,
  asker,
  picked,
  onPick,
}: {
  card: ChoicesCard;
  asker: SidebarMember | undefined;
  picked: string[];
  onPick: (picked: string[]) => void;
}) {
  return (
    <fieldset className="flex max-h-56 flex-wrap gap-2 overflow-y-auto">
      <legend className="sr-only">{card.question}</legend>
      {card.options.map((option, index) => {
        const look = card.looks?.[index];
        const drawn = look && asker?.appearance;
        return (
          <label
            key={option}
            className={cn(
              "flex min-h-[var(--touch)] cursor-pointer items-center gap-2 rounded-md border border-line bg-raised px-3 text-sm font-semibold has-checked:border-accent has-checked:bg-hover md:min-h-9",
              drawn && "w-36 flex-col gap-1.5 py-3 text-center text-xs",
            )}
          >
            {drawn ? (
              <CatAvatar
                seed={asker.handle}
                kind="agent"
                appearance={{ ...drawn, ...look } as AgentAppearance}
                size={64}
                still
              />
            ) : null}
            <input
              type={card.multiple ? "checkbox" : "radio"}
              checked={picked.includes(option)}
              onChange={() => onPick(toggled(picked, option, card.multiple))}
              className={drawn ? "sr-only" : "accent-accent"}
            />
            {option}
          </label>
        );
      })}
    </fieldset>
  );
}

/** Escape passes the open question, unless a dialog took the key. */
function useEscape(onSkip: (() => Promise<void>) | undefined) {
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("dialog[open]")) return;
      void onSkip?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onSkip]);
}

/**
 * The agent's question on top of the field that answers it: its title, the
 * answers to tick, and a way to pass it.
 */
export function QuestionPanel({
  card,
  asker,
  picked,
  onPick,
  onSkip,
  send,
}: {
  card: ChoicesCard;
  /** The agent asking, as it looks now. */
  asker: SidebarMember | undefined;
  picked: string[];
  onPick: (picked: string[]) => void;
  onSkip: (() => Promise<void>) | undefined;
  send: (
    bodyMd: string,
    mentions: Mentions,
    look: AgentAppearance,
  ) => Promise<void>;
}) {
  const { t } = useTranslation("chat");
  useEscape(onSkip);
  const aboutLooks = card.looks !== undefined;
  return (
    <div className="mb-2 flex flex-col gap-2.5 border-b border-line px-1.5 pb-3">
      <div className="flex items-start gap-3">
        <h2 className="mr-auto text-md font-semibold">{card.question}</h2>
        {onSkip === undefined ? null : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={t("composer.skip")}
            title={t("composer.skipTitle")}
            onClick={() => void onSkip()}
          >
            {t("question.skip")}
          </Button>
        )}
      </div>
      {card.options.length === 0 ? null : (
        <Options card={card} asker={asker} picked={picked} onPick={onPick} />
      )}
      {aboutLooks && asker?.appearance ? (
        <OwnCat
          seed={asker.handle}
          from={asker.appearance}
          onChoose={(look) =>
            void send(t("question.myCat"), mentionsOf("", [], []), look)
          }
        />
      ) : null}
    </div>
  );
}
