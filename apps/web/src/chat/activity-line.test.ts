import { describe, expect, it } from "vitest";
import { activityText } from "./activity-line.tsx";

describe("activityText", () => {
  it("says nothing without an active agent", () => {
    expect(activityText([])).toBe("");
  });

  it("distinguishes thinking from writing for a single agent", () => {
    expect(activityText([{ name: "Minou", phase: "thinking" }])).toBe(
      "Minou réfléchit…",
    );
    expect(activityText([{ name: "Minou", phase: "writing" }])).toBe(
      "Minou est en train d’écrire…",
    );
  });

  it("lists several agents in a compact sentence", () => {
    expect(
      activityText([
        { name: "Minou", phase: "writing" },
        { name: "Pixel", phase: "thinking" },
      ]),
    ).toBe("Minou écrit · Pixel réfléchit…");
  });
});
