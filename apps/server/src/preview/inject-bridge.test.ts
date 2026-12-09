// The bridge script a preview page carries (D-170).
import { describe, expect, it } from "vitest";
import { injectBridge, isHtml } from "./inject-bridge.ts";

const BRIDGE = '<script src="/__chagent/bridge.js" type="module"></script>';

function countOf(text: string, part: string): number {
  return text.split(part).length - 1;
}

describe("bridge injection", () => {
  it("puts the bridge right after the opening head", () => {
    const page =
      '<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<title>Chess</title>\n</head>\n<body></body>\n</html>';
    const result = injectBridge(page);

    expect(result).toContain(`<head>${BRIDGE}\n<meta charset="utf-8">`);
    expect(countOf(result, BRIDGE)).toBe(1);
  });

  it("keeps the attributes of a head written in capitals", () => {
    const page =
      '<html lang="fr"><HEAD lang="fr" data-app="x"><title>Échecs</title></HEAD></html>';

    expect(injectBridge(page)).toContain(
      `<HEAD lang="fr" data-app="x">${BRIDGE}`,
    );
  });

  it("falls back to the html tag, then to the start", () => {
    const withHtml =
      '<!doctype html><html lang="en"><body><div id="root"></div></body></html>';
    expect(injectBridge(withHtml)).toContain(`<html lang="en">${BRIDGE}`);

    const fragment = '<div id="root"></div>';
    expect(injectBridge(fragment)).toBe(`${BRIDGE}${fragment}`);
  });

  it("inserts once even when the page has two heads", () => {
    const page =
      "<html><head><title>one</title></head><body><head><title>two</title></head></body></html>";
    const result = injectBridge(page);

    expect(countOf(result, BRIDGE)).toBe(1);
    expect(result.indexOf(BRIDGE)).toBe(
      result.indexOf("<head>") + "<head>".length,
    );
  });

  it("recognises an HTML content type", () => {
    expect(isHtml("text/html")).toBe(true);
    expect(isHtml("text/html; charset=utf-8")).toBe(true);
    expect(isHtml("TEXT/HTML; Charset=UTF-8")).toBe(true);
    expect(isHtml("application/json")).toBe(false);
    expect(isHtml(undefined)).toBe(false);
  });
});
