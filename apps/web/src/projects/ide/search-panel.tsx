import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { errorText } from "../../settings/errors.ts";
import { useProjectSearch } from "../ide-queries.ts";
import { Icon, paths } from "./icons.tsx";
import { groupMatches, highlight, type SearchGroup } from "./search-model.ts";

const typingDelayMs = 300;
type Options = { caseSensitive: boolean; regex: boolean };

function Toggle(props: {
  label: string;
  text: string;
  on: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={props.label}
      title={props.label}
      aria-pressed={props.on}
      onClick={props.onClick}
      className={cn(
        "mono h-[22px] min-w-6 rounded-xs px-1.5 text-[11.5px] font-medium",
        props.on ? "bg-accent-soft text-ink" : "t3",
      )}
    >
      {props.text}
    </button>
  );
}

function Hits(props: { text: string; query: string; options: Options }) {
  const pieces = highlight(props.text, props.query, props.options);
  let offset = 0;
  return (
    <span className="truncate whitespace-pre">
      {pieces.map((piece) => {
        const key = offset;
        offset += piece.text.length;
        return piece.hit ? (
          <mark key={key} className="rounded-[3px] bg-accent-soft text-ink">
            {piece.text}
          </mark>
        ) : (
          <span key={key}>{piece.text}</span>
        );
      })}
    </span>
  );
}

function Group(props: {
  group: SearchGroup;
  query: string;
  options: Options;
  onOpen: (path: string, line: number, column: number) => void;
}) {
  const { group } = props;
  return (
    <div className="flex flex-col gap-px">
      <div className="flex h-7 items-center gap-1.5 px-2 text-ink">
        <span className="t3 flex">
          <Icon d={paths.file} size={14} />
        </span>
        <span className="truncate text-[13px] font-medium">{group.name}</span>
        <span className="t3 truncate text-[11.5px]">{group.dir}</span>
        <span className="num ml-auto rounded-full bg-raised px-[7px] py-0.5 text-[11px] text-ink-2">
          {group.matches.length}
        </span>
      </div>
      {group.matches.map((match) => (
        <button
          key={`${match.line}:${match.column}`}
          type="button"
          className="row mono flex h-6 items-center gap-2 rounded-xs pr-2 pl-[30px] text-left text-xs text-ink-2"
          onClick={() => props.onOpen(match.path, match.line, match.column)}
        >
          <span className="t3 w-5 flex-none text-right">{match.line}</span>
          <Hits text={match.text.trim()} {...props} />
        </button>
      ))}
    </div>
  );
}

/** The search view: a field with its two toggles, then the matches grouped by file. */
export function SearchPanel(props: {
  workspaceId: string;
  projectId: string;
  onOpen: (path: string, line: number, column: number) => void;
}) {
  const { t } = useTranslation("projects");
  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<Options>({
    caseSensitive: false,
    regex: false,
  });
  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), typingDelayMs);
    return () => clearTimeout(timer);
  }, [text]);
  const search = useProjectSearch(
    props.workspaceId,
    props.projectId,
    query,
    options,
  );
  const matches = search.data?.matches;
  const groups = useMemo(() => groupMatches(matches ?? []), [matches]);
  const flip = (key: keyof Options) =>
    setOptions((old) => ({ ...old, [key]: !old[key] }));
  return (
    <aside className="flex min-h-0 w-[248px] flex-none flex-col border-r border-line bg-panel text-[13px]">
      <div className="flex h-10 flex-none items-center pr-1.5 pl-3.5">
        <span className="eyebrow flex-1 truncate">{t("ide.views.search")}</span>
      </div>
      <div className="px-2.5 pb-2">
        <div className="input flex h-[34px] items-center gap-0.5 pr-1.5 pl-2.5">
          <input
            // biome-ignore lint/a11y/noAutofocus: opening the view is a request to type.
            autoFocus
            value={text}
            placeholder={t("ide.search.placeholder")}
            aria-label={t("ide.search.placeholder")}
            maxLength={200}
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") setQuery(text.trim());
            }}
            className="mono min-w-0 flex-1 bg-transparent text-[12.5px] outline-none"
          />
          <Toggle
            label={t("ide.search.case")}
            text="Aa"
            on={options.caseSensitive}
            onClick={() => flip("caseSensitive")}
          />
          <Toggle
            label={t("ide.search.regex")}
            text=".*"
            on={options.regex}
            onClick={() => flip("regex")}
          />
        </div>
        <div className="t3 px-1 pt-2 text-xs">
          {search.isError ? (
            <p role="alert" className="text-danger">
              {errorText(search.error)}
            </p>
          ) : matches === undefined ? null : matches.length === 0 ? (
            t("ide.search.none")
          ) : (
            `${t("ide.search.results", { count: matches.length })} · ${t("ide.search.files", { count: groups.length })}`
          )}
        </div>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-1.5 pb-2">
        {groups.map((group) => (
          <Group
            key={group.path}
            group={group}
            query={query}
            options={options}
            onOpen={props.onOpen}
          />
        ))}
        {search.data?.truncated ? (
          <p className="t3 px-2.5 pt-2 text-xs">{t("ide.search.truncated")}</p>
        ) : null}
      </div>
    </aside>
  );
}
