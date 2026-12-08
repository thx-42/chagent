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

  it("puts the boards' PNGs beside the HTML when asked", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    const zip = unzipSync(
      zipDesign(
        [{ path: "home.html", content: "<h1>Hi</h1>" }],
        [{ path: "png/home.png", bytes: png }],
      ),
    );
    expect(Object.keys(zip).sort()).toEqual(["home.html", "png/home.png"]);
    expect(zip["png/home.png"]).toEqual(png);
  });

  it("makes a safe file name from a title", () => {
    expect(fileStem("Site du cabinet « Lemoine »")).toBe(
      "site-du-cabinet-lemoine",
    );
    expect(fileStem("é")).toBe("e");
    expect(fileStem("…")).toBe("design");
  });
});
