import { describe, expect, it } from "vitest";
import { describeSession } from "./session-label.ts";

describe("describeSession", () => {
  it("names the browser and the device", () => {
    const iphone =
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1";
    expect(describeSession(iphone)).toBe("Safari sur iPhone");
  });

  it("recognises Chrome on a Mac", () => {
    const mac =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/130.0 Safari/537.36";
    expect(describeSession(mac)).toBe("Chrome sur Mac");
  });

  it("falls back when the user-agent is missing", () => {
    expect(describeSession(null)).toBe("Appareil inconnu");
    expect(describeSession("curl/8.0")).toBe("Appareil inconnu");
  });
});
