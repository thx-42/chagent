import type { AgentAppearance } from "@chagent/shared";
import type { CSSProperties } from "react";
import { type CatKind, catTraits } from "./cat.ts";
import "./cat.css";

export function CatAvatar({
  seed,
  kind,
  appearance,
  size = 24,
  writing = false,
}: {
  seed: string;
  kind: CatKind;
  appearance?: AgentAppearance;
  size?: number;
  writing?: boolean;
}) {
  const traits = catTraits({
    seed,
    kind,
    ...(appearance === undefined ? {} : { appearance }),
  });
  const style = {
    "--cat-hue": traits.hue,
    "--blink-period": `${traits.periods.blink}ms`,
    "--ear-period": `${traits.periods.ear}ms`,
    "--look-period": `${traits.periods.look}ms`,
    "--cat-delay": `${traits.periods.delay}ms`,
  } as CSSProperties;
  const className = [
    kind === "agent" ? "cat-agent" : "cat-human",
    writing ? "is-writing" : "",
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <svg
      className={className}
      style={style}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 12 12"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <g>
        <path
          fill="var(--cat-coat, var(--accent))"
          d="M1 1h1v1h1v1h1v1h1v1H1Z"
        />
      </g>
      <g className="cat-ear">
        <path fill="var(--cat-coat, var(--accent))" d={traits.earPath} />
      </g>
      <path
        fill="var(--cat-coat, var(--accent))"
        d="M2 4h8v1h1v2h1v2h-1v1h-1v1H2v-1H1V9H0V7h1V5h1Z"
      />
      {kind === "agent" ? (
        <path fill="var(--cat-light)" d="M2 5h1v1H2Zm7 0h1v1H9ZM4 8h4v2H4Z" />
      ) : null}
      {traits.markingsPath ? (
        <path
          fill="var(--cat-markings, var(--cat-features))"
          opacity=".42"
          d={traits.markingsPath}
        />
      ) : null}
      <g className="cat-gaze">
        <g className="cat-eyes">
          <path fill="var(--cat-features, var(--sunken))" d={traits.eyesPath} />
        </g>
      </g>
      <path fill="var(--cat-features, var(--sunken))" d="M5 8h2v1H6v1H5Z" />
    </svg>
  );
}
