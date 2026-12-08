import type { Provider } from "@chagent/shared";
import { describe, expect, it } from "vitest";
import { providerRows } from "./provider-rows.ts";

const provider = (id: string, preset: Provider["preset"]): Provider => ({
  id,
  preset,
  name: preset,
  baseUrl: "",
  apiKeyRef: null,
});

const providers = [provider("go", "opencode-go"), provider("cc", "claude")];

describe("the providers' table", () => {
  it("shows the month against the cap, with its estimate", () => {
    const [go, claude] = providerRows(
      providers,
      {
        canEdit: true,
        providers: [
          {
            providerId: "go",
            monthlyTokenCap: 2_000_000,
            inputPricePerMillion: 2,
            outputPricePerMillion: 10,
            inputTokens: 200_000,
            outputTokens: 100_000,
          },
          {
            providerId: "cc",
            monthlyTokenCap: null,
            inputPricePerMillion: null,
            outputPricePerMillion: null,
            inputTokens: 1_800_000,
            outputTokens: 0,
          },
        ],
      },
      "en",
    );
    expect(go?.figures).toEqual({
      cap: "2M",
      tokens: "300K",
      cost: "$1.4",
      percent: 15,
    });
    expect(claude?.figures).toEqual({
      cap: null,
      tokens: "1.8M",
      cost: null,
      percent: 0,
    });
  });

  it("keeps a row for each provider before the usage comes", () => {
    const rows = providerRows(providers, undefined, "fr");
    expect(rows.map((row) => [row.provider.id, row.figures])).toEqual([
      ["go", null],
      ["cc", null],
    ]);
  });
});
