import { describe, expect, it } from "vitest";
import { cn } from "./cn.ts";

describe("cn", () => {
  it("keeps the last conflicting Tailwind class", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
  });

  it("ignores falsy values", () => {
    expect(cn("text-ink", false && "hidden", undefined, "font-bold")).toBe(
      "text-ink font-bold",
    );
  });

  it("merges conditional classes with conflicts", () => {
    expect(cn("rounded-md bg-surface", true && "rounded-sm")).toBe(
      "bg-surface rounded-sm",
    );
  });
});
