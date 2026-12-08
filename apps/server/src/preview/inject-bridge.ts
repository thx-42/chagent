const BRIDGE_SCRIPT =
  '<script src="/__chagent/bridge.js" type="module"></script>';
const HEAD_OPEN = /<head(?:\s[^>]*)?>/i;
const HTML_OPEN = /<html(?:\s[^>]*)?>/i;

function insertAfter(html: string, opening: RegExp): string | undefined {
  const found = opening.exec(html);
  if (found === null) return undefined;
  const at = found.index + found[0].length;
  return html.slice(0, at) + BRIDGE_SCRIPT + html.slice(at);
}

/**
 * Puts the bridge script in an HTML document (D-170): after the opening head,
 * else after the opening html, else at the very start. It is inserted once.
 */
export function injectBridge(html: string): string {
  return (
    insertAfter(html, HEAD_OPEN) ??
    insertAfter(html, HTML_OPEN) ??
    BRIDGE_SCRIPT + html
  );
}

/** Whether a content type is an HTML document, charset aside. */
export function isHtml(contentType: string | undefined): boolean {
  if (contentType === undefined) return false;
  const mediaType = contentType.split(";")[0] ?? "";
  return mediaType.trim().toLowerCase() === "text/html";
}
