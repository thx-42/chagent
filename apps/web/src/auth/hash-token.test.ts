import { describe, expect, it } from "vitest";
import { tokenFromHash } from "./hash-token.ts";

describe("tokenFromHash", () => {
  it("reads the token from the fragment", () => {
    expect(tokenFromHash("#abc123")).toBe("abc123");
  });

  it("returns null when there is no token", () => {
    expect(tokenFromHash("")).toBeNull();
    expect(tokenFromHash("#")).toBeNull();
  });
});
