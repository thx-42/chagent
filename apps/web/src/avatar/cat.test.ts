import { agentAppearanceSchema, catHeadwear, catMoods } from "@felis/shared";
import { describe, expect, it } from "vitest";
import { defaultAppearance, drawCat } from "./cat.ts";

const base = agentAppearanceSchema.parse({ hue: 45, pattern: "solid" });
const dOf = (look: typeof base) =>
  Object.values(drawCat(look))
    .flat()
    .map((shape) => `${shape.fill} ${shape.d}`)
    .join("|");

describe("defaultAppearance", () => {
  it("is stable for a handle and differs between agents", () => {
    expect(defaultAppearance("minou", "agent")).toEqual(
      defaultAppearance("minou", "agent"),
    );
    expect(defaultAppearance("minou", "agent")).not.toEqual(
      defaultAppearance("pixel", "agent"),
    );
  });

  it("gives every human the same smiling black cat until they choose", () => {
    for (const handle of ["teo", "ana"]) {
      expect(defaultAppearance(handle, "human")).toMatchObject({
        tone: "black",
        mood: "happy",
      });
    }
  });
});

describe("drawCat", () => {
  it("draws each mood and each headwear differently", () => {
    const moods = new Set(catMoods.map((mood) => dOf({ ...base, mood })));
    const heads = new Set(catHeadwear.map((head) => dOf({ ...base, head })));
    expect(moods.size).toBe(catMoods.length);
    expect(heads.size).toBe(catHeadwear.length);
  });

  it("colours the accessories with the accent hue", () => {
    const worn = drawCat({ ...base, neck: "bowtie", accent: 120 });
    expect(worn.accessories[0]?.fill).toContain("120");
    expect(drawCat(base).accessories).toEqual([]);
  });

  it("keeps the eyes of a black cat coloured", () => {
    const eyes = drawCat({ ...base, tone: "black" }).eyes;
    expect(eyes[0]?.fill).toBe("#ffb347");
  });
});

describe("agentAppearanceSchema", () => {
  it("completes an appearance written before the new traits", () => {
    expect(base).toMatchObject({
      tone: "bright",
      mood: "neutral",
      head: "none",
    });
  });
});
