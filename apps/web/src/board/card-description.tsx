import { checklistCount, toggleChecklistItem } from "@felis/shared";
import { type ComponentProps, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { type Components, Streamdown } from "streamdown";
import { markdownRehypePlugins } from "../chat/markdown-plugins.ts";
import { MarkdownEditor } from "../library/markdown-editor.tsx";
import { Button } from "../ui/button.tsx";

type InputProps = ComponentProps<"input"> & { node?: unknown };

/** What the panel needs to know while a description is being edited. */
export type DescriptionEdit = { dirty: boolean; cancel: () => void };

/** A checklist box that stays clickable: the container tells which one it is. */
function ChecklistInput(props: InputProps) {
  const clean = { ...props, disabled: false, node: undefined };
  return (
    <input
      {...clean}
      type="checkbox"
      checked={props.checked === true}
      onChange={() => undefined}
      className="mr-1 align-middle"
    />
  );
}

const components: Components = { input: ChecklistInput };

/** Markdown with its checklist boxes wired to `onToggle`. */
function DescriptionMarkdown({
  description,
  onToggle,
}: {
  description: string;
  onToggle: (index: number) => void;
}) {
  return (
    <div
      className="streamdown mt-2 min-w-0 text-sm leading-[1.6] [&_li:has(>input)]:list-none"
      onChange={(event) => {
        const target = event.target;
        if (!(target instanceof HTMLInputElement)) return;
        if (target.type !== "checkbox") return;
        const boxes = Array.from(
          event.currentTarget.querySelectorAll('input[type="checkbox"]'),
        );
        const index = boxes.indexOf(target);
        if (index >= 0) onToggle(index);
      }}
    >
      <Streamdown
        rehypePlugins={markdownRehypePlugins}
        mode="static"
        skipHtml
        components={components}
      >
        {description}
      </Streamdown>
    </div>
  );
}

function DescriptionEditor({
  value,
  onChange,
  onSave,
  onCancel,
}: {
  value: string;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  const { t } = useTranslation("rooms");
  return (
    <div className="mt-2 flex flex-col gap-2">
      <MarkdownEditor
        label={t("board.card.description.label")}
        value={value}
        onChange={onChange}
        preview={(draft) => (
          <DescriptionMarkdown
            description={draft}
            onToggle={(index) => onChange(toggleChecklistItem(draft, index))}
          />
        )}
      />
      <div className="flex gap-2">
        <Button size="sm" onClick={onSave}>
          {t("board.card.description.save")}
        </Button>
        <Button variant="secondary" size="sm" onClick={onCancel}>
          {t("board.card.description.cancel")}
        </Button>
      </div>
    </div>
  );
}

function EmptyDescription() {
  const { t } = useTranslation("rooms");
  return (
    <div className="t3 mt-2 text-[13px]">
      <p>{t("board.card.description.empty")}</p>
      <pre className="mt-1 whitespace-pre-wrap font-mono text-xs">
        {t("board.card.description.example")}
      </pre>
    </div>
  );
}

/** A card's Markdown description, its checklist tickable, or its editor. */
export function CardDescription({
  description,
  onChange,
  onEditingChange,
}: {
  description: string;
  onChange: (description: string) => void;
  /** Told while the editor is open, so the panel may keep the draft. */
  onEditingChange?: (state: DescriptionEdit | null) => void;
}) {
  const { t } = useTranslation("rooms");
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(description);
  const count = checklistCount(description);
  const cancel = useCallback(() => setEditing(false), []);
  useEffect(() => {
    onEditingChange?.(
      editing ? { dirty: draft !== description, cancel } : null,
    );
  }, [editing, draft, description, cancel, onEditingChange]);
  useEffect(() => () => onEditingChange?.(null), [onEditingChange]);
  return (
    <section>
      <div className="flex items-center justify-between gap-2">
        <h3 className="eyebrow">{t("board.card.description.title")}</h3>
        {editing ? null : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setDraft(description);
              setEditing(true);
            }}
          >
            {t("board.card.description.edit")}
          </Button>
        )}
      </div>
      {count.total > 0 ? (
        <p title={t("board.card.checklist", count)} className="t3 mt-1 text-xs">
          ☑{" "}
          {t("board.card.description.progress", {
            done: count.done,
            total: count.total,
          })}
        </p>
      ) : null}
      {editing ? (
        <DescriptionEditor
          value={draft}
          onChange={setDraft}
          onSave={() => {
            onChange(draft);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      ) : description.trim().length === 0 ? (
        <EmptyDescription />
      ) : (
        <DescriptionMarkdown
          description={description}
          onToggle={(index) =>
            onChange(toggleChecklistItem(description, index))
          }
        />
      )}
    </section>
  );
}
