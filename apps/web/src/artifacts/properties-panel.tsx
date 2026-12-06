import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import { type Picked, tellBoard } from "./design-bridge.ts";
import { useAddComment } from "./design-queries.ts";
import type { DesignChange, DesignEditor } from "./use-design-editor.ts";

const textTags = /^(h[1-6]|p|span|a|button|label|li|strong|em|small)$/;
const textFields = ["font-size", "font-weight", "color", "text-align"] as const;
const boxFields = [
  "background-color",
  "border-radius",
  "padding",
  "margin",
  "width",
  "height",
  "gap",
  "opacity",
] as const;
type Property = (typeof textFields)[number] | (typeof boxFields)[number];
const colors = new Set<Property>(["color", "background-color"]);

/** One property: shown at once on the board, saved when left. */
function Field({
  picked,
  property,
  frame,
  onSave,
}: {
  picked: Picked;
  property: Property;
  frame: Window | undefined;
  onSave: (value: string) => void;
}) {
  const { t } = useTranslation("artifacts");
  const saved = picked.look[property] ?? "";
  const [value, setValue] = useState(saved);
  const change = (next: string) => {
    setValue(next);
    tellBoard(frame, { kind: "style", id: picked.id, property, value: next });
  };
  const commit = () => {
    if (value.trim() !== saved) onSave(value.trim());
  };
  return (
    <label className="flex items-center justify-between gap-2 text-sm">
      <span className="text-muted">{t(`editor.property.${property}`)}</span>
      <span className="flex w-32 items-center gap-1 rounded-sm border border-line bg-bg px-1.5">
        {colors.has(property) && /^#[0-9A-F]{6}$/i.test(value) ? (
          <input
            type="color"
            aria-label={t(`editor.property.${property}`)}
            value={value}
            onChange={(event) => change(event.target.value.toUpperCase())}
            onBlur={commit}
            className="size-5 flex-none border-0 bg-transparent p-0"
          />
        ) : null}
        <input
          value={value}
          maxLength={100}
          onChange={(event) => change(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
          }}
          className="min-h-8 w-full min-w-0 bg-transparent font-mono text-xs outline-none"
        />
      </span>
    </label>
  );
}

/** What the human says about the element, or every element of its style. */
function ElementComment({
  artifactId,
  boardTitle,
  editor,
  count,
}: {
  artifactId: string;
  boardTitle: string;
  editor: DesignEditor;
  count: number;
}) {
  const { t } = useTranslation("artifacts");
  const add = useAddComment(artifactId);
  const [text, setText] = useState("");
  const picked = editor.picked;
  if (!picked) return null;
  const grouped = picked.group !== null && count > 1;
  const scope = grouped ? editor.scope : "one";
  return (
    <form
      className="mt-auto grid gap-2 rounded-sm bg-bg p-2"
      onSubmit={(event) => {
        event.preventDefault();
        add.mutate(
          {
            board: picked.board,
            boardTitle,
            element: { id: picked.id, scope },
            text: text.trim(),
          },
          { onSuccess: () => setText("") },
        );
      }}
    >
      <small className="text-xs text-muted">{t("editor.commentFor")}</small>
      <textarea
        rows={2}
        value={text}
        maxLength={2000}
        aria-label={t("editor.commentFor")}
        onChange={(event) => setText(event.target.value)}
        className="rounded-sm border border-line bg-surface p-2 text-sm"
      />
      {grouped ? (
        <fieldset className="grid gap-1 text-xs">
          <legend className="sr-only">{t("editor.scope")}</legend>
          {(["all", "one"] as const).map((each) => (
            <label key={each} className="flex items-center gap-2">
              <input
                type="radio"
                name="scope"
                checked={editor.scope === each}
                onChange={() => editor.setScope(each)}
              />
              {t(`editor.${each}`, { count })}
            </label>
          ))}
        </fieldset>
      ) : null}
      {add.isSuccess ? (
        <small className="text-xs text-human">{t("design.sentTo")}</small>
      ) : null}
      {add.error ? (
        <small className="text-xs text-danger">{add.error.message}</small>
      ) : null}
      <Button type="submit" disabled={add.isPending || text.trim() === ""}>
        {t("design.send")}
      </Button>
    </form>
  );
}

/** The picked element's look, changed by hand, and a comment for the agent. */
export function PropertiesPanel({
  artifactId,
  editor,
  titleOf,
  save,
}: {
  artifactId: string;
  editor: DesignEditor;
  titleOf: (file: string) => string;
  save: (change: DesignChange) => void;
}) {
  const { t } = useTranslation("artifacts");
  const picked = editor.picked;
  if (!picked) return null;
  const count = editor.groupCount(picked.group);
  const textual = picked.text !== null || textTags.test(picked.tag);
  const fields: readonly Property[] = textual
    ? [...textFields, ...boxFields]
    : boxFields;
  const saveStyle = (property: Property) => (value: string) =>
    save({
      board: picked.board,
      edits: [{ id: picked.id, style: { [property]: value } }],
    });
  return (
    <aside
      aria-label={t("editor.properties")}
      // A new element, or the same one reloaded: fields start from its look.
      key={`${picked.board}:${picked.id}:${JSON.stringify(picked.look)}`}
      className="flex w-64 flex-none flex-col gap-3 overflow-y-auto border-l border-line bg-surface p-3"
    >
      <div className="flex items-baseline gap-2">
        <b className="truncate">{picked.group ?? picked.tag}</b>
        <small className="font-mono text-xs text-muted">{picked.tag}</small>
        <button
          type="button"
          aria-label={t("editor.unpick")}
          onClick={() => editor.setPicked(undefined)}
          className="ml-auto min-h-7 px-2 text-sm"
        >
          ×
        </button>
      </div>
      {picked.group !== null && count > 1 ? (
        <p className="rounded-sm bg-accent-soft px-2 py-1.5 text-xs">
          {t("editor.group", { group: picked.group, count })}
        </p>
      ) : null}
      {picked.text !== null ? (
        <small className="text-xs text-muted">{t("editor.rewrite")}</small>
      ) : null}
      {fields.map((property) => (
        <Field
          key={property}
          picked={picked}
          property={property}
          frame={editor.frameOf(picked.board)}
          onSave={saveStyle(property)}
        />
      ))}
      <ElementComment
        artifactId={artifactId}
        boardTitle={titleOf(picked.board)}
        editor={editor}
        count={count}
      />
    </aside>
  );
}
