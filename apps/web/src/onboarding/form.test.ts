import type { CreateProvider, CreateWorkspace } from "@chagent/shared";
import { describe, expect, it } from "vitest";
import {
  buildProviderBody,
  buildWorkspaceBody,
  defaultIcon,
  detectedTimeZone,
  iconInput,
  timeZones,
} from "./form.ts";

describe("buildWorkspaceBody", () => {
  it("keeps a valid workspace body for the API", () => {
    const body: CreateWorkspace = buildWorkspaceBody({
      name: "  Maison ",
      icon: "M",
      locale: "fr",
      timezone: "Europe/Paris",
    });
    expect(body).toEqual({
      name: "Maison",
      icon: "M",
      locale: "fr",
      timezone: "Europe/Paris",
      color: "#7b93ff",
    });
  });

  it("rejects an unknown time zone with a French message", () => {
    expect(() =>
      buildWorkspaceBody({
        name: "Maison",
        icon: "M",
        locale: "fr",
        timezone: "Mars/Olympus",
      }),
    ).toThrow(/fuseau horaire/);
  });
});

describe("buildProviderBody", () => {
  it("names a preset provider after its preset", () => {
    const body: CreateProvider = buildProviderBody({
      preset: "deepseek",
      baseUrl: "https://ignored.example/v1",
      apiKey: " sk-test ",
    });
    expect(body).toEqual({
      preset: "deepseek",
      name: "deepseek",
      apiKey: "sk-test",
    });
  });

  it("requires a base URL only for openai-compatible", () => {
    expect(() =>
      buildProviderBody({
        preset: "openai-compatible",
        baseUrl: "",
        apiKey: "sk-test",
      }),
    ).toThrow(/adresse de base/);
    expect(
      buildProviderBody({
        preset: "openai-compatible",
        baseUrl: "https://api.example.fr/v1",
        apiKey: "sk-test",
      }),
    ).toMatchObject({ baseUrl: "https://api.example.fr/v1" });
  });

  it("rejects an empty key", () => {
    expect(() =>
      buildProviderBody({ preset: "opencode-go", baseUrl: "", apiKey: "  " }),
    ).toThrow(/clé API/);
  });
});

describe("icon and time zone helpers", () => {
  it("derives the icon from the workspace name", () => {
    expect(defaultIcon("maison")).toBe("M");
    expect(defaultIcon("  ")).toBe("·");
    expect(timeZones()).toContain("UTC");
    expect(timeZones()).toContain(detectedTimeZone());
  });
});

describe("iconInput", () => {
  it("keeps only the latest character, whole emoji included", () => {
    expect(iconInput("Maison")).toBe("n");
    expect(iconInput("A🏠")).toBe("🏠");
    expect(iconInput("👨‍👩‍👧")).toBe("👨‍👩‍👧");
    expect(iconInput("🇫🇷")).toBe("🇫🇷");
    expect(iconInput("  ")).toBe("");
  });
});
