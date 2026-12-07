import type { DesignToken } from "@chagent/shared";
import { type ReactNode, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import { type Picked, tellBoard } from "./design-bridge.ts";
import { Icon } from "./design-icons.tsx";
import { useAddComment } from "./design-queries.ts";
import { colorTokens, tokenReference } from "./tweaks-model.ts";
import type { DesignChange, DesignEditor } from "./use-design-editor.ts";

const textTags = /^(h[1-6]|p|span|a|button|label|li|strong|em|small)$/;
const sections = [
  { name: "text", fields: ["font-size", "font-weight", "color", "text-align"] },
  { name: "size", fields: ["width", "height"] },
  { name: "layout", fields: ["gap", "padding", "margin"] },
  {
    name: "appearance",
    fields: ["background-color", "border-radius", "opacity"],
  },
] as const;
type Property = (typeof sections)[number]["fields"][number];
const colors = new Set<Property>(["color", "background-color"]);

/** One property: shown at once on the board, saved when left. */
function Field({
  picked,
  property,
  frame,
  tokens,
  onSave,
}: {
  picked: Picked;
  property: Property;
  frame: Window | undefined;
  tokens: DesignToken[];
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
  const swatches = colors.has(property) ? tokens : [];
  const use = (token: DesignToken) => {
    const reference = tokenReference(token);
    change(reference);
    onSave(reference);
  };
  return (
    <div className="grid gap-1.5">
      {swatches.length > 0 ? (
        <span className="flex flex-wrap items-center gap-1">
          {swatches.map((token) => (
            <button
              key={token.name}
              type="button"
              title={token.label}
              aria-label={token.label}
              aria-pressed={value === tokenReference(token)}
              onClick={() => use(token)}
              className={cn(
                "size-5 rounded-full border border-line-2",
                value === tokenReference(token) && "ring-2 ring-accent",
              )}
              style={{ background: token.value }}
            />
          ))}
        </span>
      ) : null}
      <label className="flex items-center justify-between gap-2 text-[13px]">
        <span className="t2">{t(`editor.property.${property}`)}</span>
        <span className="flex w-32 items-center gap-1">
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
            className="input mono h-8 w-full min-w-0 px-2 text-xs"
          />
        </span>
      </label>
    </div>
  );
}

/** A foldable group of fields; open at first. */
function Section({
  name,
  children,
}: {
  name: (typeof sections)[number]["name"];
  children: ReactNode;
}) {
  const { t } = useTranslation("artifacts");
  const [open, setOpen] = useState(true);
  return (
    <section className="grid gap-2 border-b border-line px-3 py-2">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex h-6 items-center justify-between text-xs font-semibold text-ink-2"
      >
        {t(`design.section.${name}`)}
        <span className={open ? "" : "-rotate-90"}>
          <Icon name="chevron" size={14} />
        </span>
      </button>
      {open ? children : null}
    </section>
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
      className="mt-auto grid gap-2 border-t border-line p-3"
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
      <small className="t3 text-xs">{t("editor.commentFor")}</small>
      <textarea
        rows={2}
        value={text}
        maxLength={2000}
        aria-label={t("editor.commentFor")}
        onChange={(event) => setText(event.target.value)}
        className="textarea"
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
        <small className="text-xs text-ok">{t("design.sentTo")}</small>
      ) : null}
      {add.error ? (
        <small className="text-xs text-danger">{add.error.message}</small>
      ) : null}
      <button
        type="submit"
        className="btn btn-accent btn-sm"
        disabled={add.isPending || text.trim() === ""}
      >
        {t("design.send")}
      </button>
    </form>
  );
}

/** The picked element's look, changed by hand, and a comment for the agent. */
export function PropertiesPanel({
  artifactId,
  editor,
  titleOf,
  tokens,
  save,
}: {
  artifactId: string;
  editor: DesignEditor;
  tokens: DesignToken[];
  titleOf: (file: string) => string;
  save: (change: DesignChange) => void;
}) {
  const { t } = useTranslation("artifacts");
  const picked = editor.picked;
  if (!picked) return null;
  const count = editor.groupCount(picked.group);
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
      className="flex min-h-full flex-col"
    >
      <div className="flex items-baseline gap-2 border-b border-line px-3 py-2">
        <b className="truncate">{picked.group ?? picked.tag}</b>
        <small className="t3 mono text-xs">{picked.tag}</small>
        <button
          type="button"
          aria-label={t("editor.unpick")}
          onClick={() => editor.setPicked(undefined)}
          className="icon-btn ml-auto size-6 text-sm"
        >
          ×
        </button>
      </div>
      {picked.group !== null && count > 1 ? (
        <p className="mx-3 mt-2 rounded-sm bg-hover px-2 py-1.5 text-xs">
          {t("editor.group", { group: picked.group, count })}
        </p>
      ) : null}
      {picked.text !== null ? (
        <small className="t3 px-3 pt-2 text-xs">{t("editor.rewrite")}</small>
      ) : null}
      {sections
        .filter(
          (section) =>
            section.name !== "text" ||
            picked.text !== null ||
            textTags.test(picked.tag),
        )
        .map((section) => (
          <Section key={section.name} name={section.name}>
            {section.fields.map((property) => (
              <Field
                key={property}
                picked={picked}
                property={property}
                frame={editor.frameOf(picked.board)}
                tokens={colorTokens(tokens)}
                onSave={saveStyle(property)}
              />
            ))}
          </Section>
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
