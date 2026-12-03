import { describe, expect, it } from "vitest";
import { catTraits } from "./cat.ts";

describe("catTraits", () => {
  it("is deterministic for a seed", () => {
    expect(catTraits({ seed: "teo", kind: "agent" })).toEqual(
      catTraits({ seed: "teo", kind: "agent" }),
    );
  });

  it("gives different traits to different seeds", () => {
    const first = catTraits({ seed: "alice", kind: "agent" });
    const second = catTraits({ seed: "bob", kind: "agent" });
    expect(first).not.toEqual(second);
  });

  it("uses the appearance hue and pattern", () => {
    const traits = catTraits({
      seed: "alice",
      kind: "agent",
      appearance: { hue: 200, pattern: "stripes" },
    });
    expect(traits.hue).toBe(200);
    expect(traits.pattern).toBe("stripes");
    expect(traits.markingsPath).not.toBe("");
  });

  it("gives humans no agent hue", () => {
    const traits = catTraits({ seed: "@teo", kind: "human" });
    expect(traits.kind).toBe("human");
    expect(traits.hue).toBeUndefined();
  });

  // Reference values rendered by docs/maquettes/commun.js, the approved mock-up.
  it.each([
    ["@minou", 51, "M3 6h1v2H3Zm5 0h1v2H8Z", ""],
    [
      "@pixel",
      267,
      "M3 6h2v2H3Zm4 0h2v2H7Z",
      "M5 4h2v1H5ZM2 8h1v1H2Zm7 0h1v1H9Z",
    ],
  ])("draws %s like the mock-up", (seed, hue, eyesPath, markingsPath) => {
    expect(catTraits({ seed, kind: "agent" })).toMatchObject({
      hue,
      earPath: "M10 1h1v6H6V5h1V4h1V3h1V2h1Z",
      eyesPath,
      markingsPath,
    });
  });
});
