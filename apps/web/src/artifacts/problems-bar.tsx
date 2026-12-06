import { useMutation } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { ApiError, apiVoid } from "../lib/api.ts";
import { Button } from "../ui/button.tsx";
import type { PageProblem } from "./bridge-host.ts";

type Seen = { page: string | undefined; list: PageProblem[] };

/** The errors a page met, forgotten when another version is shown. */
export function usePageProblems(page: string | undefined) {
  const [seen, setSeen] = useState<Seen>({ page: undefined, list: [] });
  const onProblem = useCallback(
    (problem: PageProblem) =>
      setSeen((before) => {
        const list = before.page === page ? before.list : [];
        return { page, list: list.length >= 10 ? list : [...list, problem] };
      }),
    [page],
  );
  return [seen.page === page ? seen.list : [], onProblem] as const;
}

/**
 * What broke while the page ran (D-125), and the way to hand it to the
 * agent that made it, like Claude's "Fix" button.
 */
export function ProblemsBar({
  artifactId,
  version,
  problems,
}: {
  artifactId: string;
  version: number;
  problems: PageProblem[];
}) {
  const { t } = useTranslation("artifacts");
  const lines = problems.map((problem) =>
    t(`problems.${problem.kind}`, { detail: problem.detail }),
  );
  const fix = useMutation({
    mutationFn: () =>
      apiVoid(`/api/artifacts/${encodeURIComponent(artifactId)}/problems`, {
        method: "POST",
        body: { version, problems: lines },
      }),
  });
  if (problems.length === 0) return null;
  return (
    <div
      role="alert"
      className="grid gap-2 border-b border-line bg-danger/10 px-3 py-2 text-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <b className="mr-auto">
          {t("problems.title", { count: problems.length })}
        </b>
        {fix.isSuccess ? (
          <span className="text-muted">{t("problems.sent")}</span>
        ) : (
          <Button
            variant="secondary"
            disabled={fix.isPending}
            onClick={() => fix.mutate()}
          >
            {t("problems.fix")}
          </Button>
        )}
      </div>
      <details>
        <summary className="cursor-pointer text-xs text-muted">
          {t("problems.show")}
        </summary>
        <ul className="mt-1 grid gap-1 font-mono text-xs">
          {lines.map((line, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the same error can come twice.
            <li key={index}>{line}</li>
          ))}
        </ul>
      </details>
      {fix.error ? (
        <p className="text-xs text-danger">
          {fix.error instanceof ApiError
            ? fix.error.message
            : t("bridge.failed")}
        </p>
      ) : null}
    </div>
  );
}
