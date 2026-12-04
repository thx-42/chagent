import { type SidebarMember, skillsSchema, type Upload } from "@chagent/shared";
import { useQuery } from "@tanstack/react-query";
import { type KeyboardEvent, useState } from "react";
import { api } from "../lib/api.ts";
import {
  applyToken,
  commands,
  findTrigger,
  type Trigger,
} from "./mention-trigger.ts";
import type { Pick } from "./use-draft.ts";

/** What the menu can offer: who and what lives in the workspace. */
export type SuggestSource = {
  workspaceId: string;
  members: readonly SidebarMember[];
  files: readonly Upload[];
};

type Item = { key: string; token: string; hint: string; pick?: Pick };

const limit = 8;

function useSkillList(workspaceId: string, enabled: boolean) {
  return useQuery({
    queryKey: ["skills", workspaceId],
    enabled,
    queryFn: async () =>
      (
        await api(
          `/api/workspaces/${encodeURIComponent(workspaceId)}/skills`,
          skillsSchema,
        )
      ).skills,
  });
}

function matches(query: string, ...fields: (string | undefined)[]) {
  const wanted = query.toLowerCase();
  return fields.some((field) => field?.toLowerCase().includes(wanted));
}

function itemsFor(
  trigger: Trigger,
  source: SuggestSource,
  skills: { name: string; description: string }[],
): Item[] {
  const { query } = trigger;
  if (trigger.char === "/") {
    return commands
      .filter((command) => command.name.startsWith(query.toLowerCase()))
      .map((c) => ({ key: c.name, token: `/${c.name}`, hint: c.hint }));
  }
  if (trigger.char === "@") {
    return source.members
      .filter((m) => matches(query, m.handle, m.displayName))
      .map((m) => {
        const token = `@${m.handle}`;
        const hint =
          m.kind === "agent" ? `${m.displayName} · agent` : m.displayName;
        return {
          key: m.id,
          token,
          hint,
          pick: { kind: "member", id: m.id, token },
        };
      });
  }
  if (trigger.char === "#") {
    return source.files
      .filter((file) => matches(query, file.name))
      .map((file) => {
        const token = `#${file.name}`;
        return {
          key: file.id,
          token,
          hint: file.mediaType,
          pick: { kind: "file", id: file.id, token },
        };
      });
  }
  return skills
    .filter((skill) => matches(query, skill.name, skill.description))
    .map((skill) => {
      const token = `$${skill.name}`;
      return {
        key: skill.name,
        token,
        hint: skill.description,
        pick: { kind: "skill", id: skill.name, token },
      };
    });
}

/**
 * The menu under the caret for / @ # $ : the keys move in it, Enter or Tab
 * writes the token and remembers what it names.
 */
export function useMentionMenu(input: {
  source: SuggestSource | undefined;
  text: string;
  caret: number;
  onApply: (next: { text: string; caret: number }, pick?: Pick) => void;
}) {
  const { source, text, caret } = input;
  const [active, setActive] = useState(0);
  const [closedAt, setClosedAt] = useState<string | undefined>(undefined);
  const trigger = source ? findTrigger(text, caret) : undefined;
  const skills = useSkillList(source?.workspaceId ?? "", trigger?.char === "$");
  const items =
    trigger && source && closedAt !== text
      ? itemsFor(trigger, source, skills.data ?? []).slice(0, limit)
      : [];
  const open = items.length > 0;
  const current = Math.min(active, items.length - 1);

  function choose(item: Item | undefined): void {
    if (!item || !trigger) return;
    input.onApply(applyToken(text, trigger, caret, item.token), item.pick);
    setActive(0);
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): boolean {
    if (!open) return false;
    const moves: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
    const move = moves[event.key];
    if (move !== undefined) {
      setActive((current + move + items.length) % items.length);
    } else if (event.key === "Enter" || event.key === "Tab") {
      choose(items[current]);
    } else if (event.key === "Escape") {
      setClosedAt(text);
    } else {
      return false;
    }
    event.preventDefault();
    return true;
  }

  const menu = open ? (
    <MentionList items={items} active={current} onChoose={choose} />
  ) : null;
  return { menu, onKeyDown, open };
}

function MentionList({
  items,
  active,
  onChoose,
}: {
  items: Item[];
  active: number;
  onChoose: (item: Item) => void;
}) {
  return (
    <div
      role="listbox"
      aria-label="Suggestions"
      className="absolute bottom-full left-0 z-20 mb-1 max-h-72 w-full max-w-md overflow-y-auto rounded-sm border border-line bg-surface py-1 shadow-[var(--shadow-soft)]"
    >
      {items.map((item, index) => (
        <div
          tabIndex={-1}
          key={item.key}
          role="option"
          aria-selected={index === active}
          className="flex min-h-[var(--touch)] cursor-pointer items-baseline gap-3 px-3 py-2 aria-selected:bg-sunken"
          onMouseDown={(event) => {
            event.preventDefault();
            onChoose(item);
          }}
        >
          <span className="font-mono text-sm text-ink">{item.token}</span>
          <span className="truncate text-xs text-muted">{item.hint}</span>
        </div>
      ))}
    </div>
  );
}
