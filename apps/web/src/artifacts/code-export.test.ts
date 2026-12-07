import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { fileStem, zipDesign } from "./code-export.ts";

describe("code export", () => {
  it("zips every file of the version at its own path", () => {
    const zip = unzipSync(
      zipDesign([
        { path: "canvas.json", content: '{"boards":[]}' },
        { path: "home.html", content: "<h1>Cabinet Lemoine</h1>" },
      ]),
    );
    expect(Object.keys(zip).sort()).toEqual(["canvas.json", "home.html"]);
    expect(strFromU8(zip["home.html"] ?? new Uint8Array())).toBe(
      "<h1>Cabinet Lemoine</h1>",
    );
  });

  it("makes a safe file name from a title", () => {
    expect(fileStem("Site du cabinet « Lemoine »")).toBe(
      "site-du-cabinet-lemoine",
    );
    expect(fileStem("é")).toBe("e");
    expect(fileStem("…")).toBe("design");
  });
});
