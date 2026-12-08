import type { ProjectProblem } from "@chagent/shared";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { errorText } from "../../settings/errors.ts";
import { Icon, paths } from "./icons.tsx";
import type { useProjectProblems } from "./run-queries.ts";
import { groupMatches, type SearchGroup } from "./search-model.ts";

type Problems = ReturnType<typeof useProjectProblems>;
type Open = (path: string, line: number, column: number) => void;

function ProblemRow({
  problem,
  onOpen,
}: {
  problem: ProjectProblem;
  onOpen: Open;
}) {
  const { t } = useTranslation("projects");
  const [first = ""] = problem.message.split("\n");
  return (
    <button
      type="button"
      title={problem.message}
      className="row flex h-6 items-center gap-2 rounded-xs pr-2 pl-[30px] text-left text-xs text-ink-2"
      onClick={() => onOpen(problem.path, problem.line, problem.column)}
    >
      <span
        role="img"
        aria-label={t(`ide.problems.${problem.severity}`)}
        className={cn(
          "dot size-1.5 flex-none",
          problem.severity === "error" ? "err" : "warn",
        )}
      />
      <span className="min-w-0 flex-1 truncate">{first}</span>
      <span className="t3 flex-none">{problem.source}</span>
      <span className="mono num t3 flex-none">
        {problem.line}:{problem.column}
      </span>
    </button>
  );
}

function FileGroup(props: {
  group: SearchGroup<ProjectProblem>;
  onOpen: Open;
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
      {group.matches.map((problem) => (
        <ProblemRow
          key={`${problem.line}:${problem.column}:${problem.message}`}
          problem={problem}
          onOpen={props.onOpen}
        />
      ))}
    </div>
  );
}

type Note =
  `ide.problems.${"notRun" | "noCommand" | "timedOut" | "none" | "truncated"}`;

function noteOf(problems: Problems): Note | null {
  const data = problems.data;
  if (data === undefined) {
    return problems.isFetching ? null : "ide.problems.notRun";
  }
  if (data.command === null) return "ide.problems.noCommand";
  if (data.timedOut) return "ide.problems.timedOut";
  if (data.problems.length === 0) return "ide.problems.none";
  return data.truncated ? "ide.problems.truncated" : null;
}

/** What stands above the list: an error, a note, or nothing. */
function Notice({ problems }: { problems: Problems }) {
  const { t } = useTranslation("projects");
  if (problems.isError) {
    return (
      <p role="alert" className="px-3.5 py-2 text-danger text-sm">
        {errorText(problems.error)}
      </p>
    );
  }
  const note = noteOf(problems);
  return note === null ? null : (
    <p className="t3 px-3.5 py-2 text-sm">{t(note)}</p>
  );
}

/** The Problems tab: « Vérifier » runs the project's check command; a click opens the file at the line. */
export function ProblemsView({
  problems,
  onOpen,
}: {
  problems: Problems;
  onOpen: Open;
}) {
  const { t } = useTranslation("projects");
  const list = problems.data?.problems;
  const groups = useMemo(() => groupMatches(list ?? []), [list]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-9 flex-none items-center gap-3 px-3.5">
        <button
          type="button"
          className="btn btn-sm"
          disabled={problems.isFetching}
          onClick={() => void problems.refetch()}
        >
          {t(
            problems.isFetching
              ? "ide.problems.checking"
              : "ide.problems.check",
          )}
        </button>
        {problems.data?.command ? (
          <span className="mono t3 min-w-0 truncate text-xs">
            {problems.data.command}
          </span>
        ) : null}
      </div>
      <Notice problems={problems} />
      <div className="min-h-0 flex-1 overflow-auto px-2 pb-1.5">
        {groups.map((group) => (
          <FileGroup key={group.path} group={group} onOpen={onOpen} />
        ))}
      </div>
    </div>
  );
}
