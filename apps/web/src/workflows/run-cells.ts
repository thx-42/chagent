import type { WorkflowRunView } from "@chagent/shared";

type Step = WorkflowRunView["steps"][number];

const MAX = 60;

/** One line of text, cut after 60 characters. */
function clip(value: string): string {
  const line = value.trim().replace(/\s+/g, " ");
  return line.length > MAX ? line.slice(0, MAX).trimEnd() : line;
}

function meaningful(value: string | null | undefined): string | undefined {
  const line = value?.trim() ?? "";
  return line === "" ? undefined : line;
}

/** The most telling text of a step: its error, then reply, output, any field. */
export function excerptOf(step: Step): string {
  const failure = meaningful(step.error);
  if (failure !== undefined) return clip(failure);

  const output = step.output ?? {};
  const preferred = meaningful(output.reply) ?? meaningful(output.output);
  if (preferred !== undefined) return clip(preferred);

  for (const value of Object.values(output)) {
    const line = meaningful(value);
    if (line !== undefined) return clip(line);
  }
  return "";
}

export type RunCell = {
  status: Step["status"] | null;
  excerpt: string;
};

/** One node in one run; empty when the node did not run. */
export function cellOf(run: WorkflowRunView, nodeId: string): RunCell {
  const step = run.steps.find((candidate) => candidate.nodeId === nodeId);
  return step === undefined
    ? { status: null, excerpt: "" }
    : { status: step.status, excerpt: excerptOf(step) };
}

/** The states of a run, keyed by node, for the canvas. */
export function statesOf(run: WorkflowRunView): Record<string, Step["status"]> {
  return Object.fromEntries(
    run.steps.map((step) => [step.nodeId, step.status]),
  );
}

/** The local time of an instant, as HH:MM. */
export function timeLabel(value: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
}
