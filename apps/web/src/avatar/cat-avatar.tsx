import type { AgentAppearance } from "@chagent/shared";
import type { CSSProperties } from "react";
import { type CatKind, catPeriods, defaultAppearance, drawCat } from "./cat.ts";
import type { Shape } from "./cat-shapes.ts";
import "./cat.css";

function Shapes({ shapes }: { shapes: Shape[] }) {
  return shapes.map((shape) => (
    <path
      key={`${shape.fill}${shape.d}`}
      fill={shape.fill}
      d={shape.d}
      opacity={shape.opacity}
    />
  ));
}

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
  const drawing = drawCat(appearance ?? defaultAppearance(seed, kind));
  const periods = catPeriods(seed);
  const style = {
    "--blink-period": `${periods.blink}ms`,
    "--ear-period": `${periods.ear}ms`,
    "--look-period": `${periods.look}ms`,
    "--cat-delay": `${periods.delay}ms`,
  } as CSSProperties;

  return (
    <svg
      className={writing ? "cat is-writing" : "cat"}
      style={style}
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="-1 -2.75 18 18"
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <g className="cat-ear">
        <Shapes shapes={drawing.ear} />
      </g>
      <Shapes shapes={drawing.head} />
      <g className="cat-gaze">
        <g className="cat-eyes">
          <Shapes shapes={drawing.eyes} />
        </g>
      </g>
      <Shapes shapes={drawing.face} />
      <Shapes shapes={drawing.accessories} />
    </svg>
  );
}
