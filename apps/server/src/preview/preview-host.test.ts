// The other origin a preview lives on (D-170).
import { describe, expect, it } from "vitest";
import {
  previewDomainOf,
  previewLabelOf,
  previewOriginOf,
} from "./preview-host.ts";

const LABEL = "mfrggzdfmztwq2lknnwg23tpob";

describe("preview domain", () => {
  it("falls back to localhost for a local chagent origin", () => {
    expect(previewDomainOf("http://localhost:3000", undefined)).toBe(
      "localhost",
    );
    expect(previewDomainOf("http://127.0.0.1:3000", undefined)).toBe(
      "localhost",
    );
    expect(previewDomainOf("http://[::1]:3000", undefined)).toBe("localhost");
  });

  it("reports no preview for a public origin without a domain", () => {
    expect(
      previewDomainOf("https://chagent.example.com", undefined),
    ).toBeUndefined();
  });

  it("uses the configured domain", () => {
    expect(
      previewDomainOf("https://chagent.example.com", "preview.example.com"),
    ).toBe("preview.example.com");
  });
});

describe("preview label", () => {
  it("reads the label of a preview host, whatever its case", () => {
    expect(previewLabelOf(`p-${LABEL}.localhost:3000`, "localhost")).toBe(
      LABEL,
    );
    expect(
      previewLabelOf(`P-${LABEL.toUpperCase()}.LOCALHOST:3000`, "localhost"),
    ).toBe(LABEL);
  });

  it("refuses every other host", () => {
    expect(previewLabelOf("localhost:3000", "localhost")).toBeUndefined();
    expect(
      previewLabelOf(`x.p-${LABEL}.localhost`, "localhost"),
    ).toBeUndefined();
    expect(
      previewLabelOf(`p-${LABEL.slice(1)}.localhost`, "localhost"),
    ).toBeUndefined();
    expect(
      previewLabelOf(`p-${LABEL}.example.com`, "localhost"),
    ).toBeUndefined();
    expect(previewLabelOf(undefined, "localhost")).toBeUndefined();
  });
});

describe("preview origin", () => {
  it("keeps chagent's protocol and port", () => {
    expect(previewOriginOf("http://localhost:3000", "localhost", LABEL)).toBe(
      `http://p-${LABEL}.localhost:3000`,
    );
    expect(
      previewOriginOf(
        "https://chagent.example.com",
        "preview.example.com",
        LABEL,
      ),
    ).toBe(`https://p-${LABEL}.preview.example.com`);
  });
});
