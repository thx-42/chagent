// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, test } from "vitest";
import { CardDescription } from "./card-description.tsx";

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });

afterEach(() => {
  document.body.replaceChildren();
});

test("clicking a checklist box toggles that item", () => {
  const changes: string[] = [];
  const root = document.createElement("div");
  document.body.append(root);
  act(() => {
    createRoot(root).render(
      <CardDescription
        description={"- [x] a\n- [ ] b"}
        onChange={(next) => changes.push(next)}
      />,
    );
  });

  const boxes = root.querySelectorAll('input[type="checkbox"]');
  expect(boxes).toHaveLength(2);
  const second = boxes[1];
  if (!(second instanceof HTMLInputElement)) {
    throw new Error("the second checklist box is missing");
  }
  act(() => second.click());

  expect(changes).toEqual(["- [x] a\n- [x] b"]);
});
