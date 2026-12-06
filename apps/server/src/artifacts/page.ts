/** Where an artifact's scripts, styles and fonts may come from (D-120). */
const cdns = [
  "https://cdn.jsdelivr.net",
  "https://cdnjs.cloudflare.com",
  "https://unpkg.com",
];

/**
 * An artifact runs scripts in an opaque origin: no cookies, no chagent API,
 * no network but the CDNs and its own files, framed by chagent only.
 */
export function filesPolicy(prefix: string): string {
  const own = [prefix, ...cdns].join(" ");
  return [
    "sandbox allow-scripts allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox",
    "default-src 'none'",
    `script-src 'unsafe-inline' 'unsafe-eval' ${own}`,
    `style-src 'unsafe-inline' ${own} https://fonts.googleapis.com`,
    `font-src data: ${own} https://fonts.gstatic.com`,
    `img-src data: blob: ${prefix}`,
    `media-src data: blob: ${prefix}`,
    `connect-src ${prefix}`,
    `worker-src blob: ${prefix}`,
    "form-action 'none'",
    "base-uri 'none'",
    "frame-ancestors 'self'",
  ].join("; ");
}

/**
 * The bridge to the frame around the page: `chagent.storage`, `.shared`
 * beside it, `chagent.ask` (D-124), and the viewer's theme as `data-theme`. Opened alone, outside
 * chagent, its calls fail at once instead of waiting forever.
 */
const bridge = `(() => {
  const framed = window.parent !== window;
  const waiting = new Map();
  let last = 0;
  const call = (method, args) => new Promise((resolve, reject) => {
    if (!framed) return reject(new Error("chagent is not around this page"));
    last += 1;
    waiting.set(last, { resolve, reject });
    parent.postMessage({ chagent: "call", id: last, method, args }, "*");
  });
  addEventListener("message", (event) => {
    if (!framed || event.source !== parent) return;
    const data = event.data || {};
    if (data.chagent === "theme") {
      document.documentElement.dataset.theme = String(data.theme);
    }
    if (data.chagent !== "reply") return;
    const pending = waiting.get(data.id);
    if (!pending) return;
    waiting.delete(data.id);
    if (data.error) pending.reject(new Error(String(data.error)));
    else pending.resolve(data.value);
  });
  const scope = (name) => Object.freeze({
    get: (key) => call("storage.get", { scope: name, key: String(key) }),
    set: (key, value) => call("storage.set", { scope: name, key: String(key), value }),
    delete: (key) => call("storage.delete", { scope: name, key: String(key) }),
    list: (prefix = "") => call("storage.list", { scope: name, prefix: String(prefix) }),
  });
  window.chagent = Object.freeze({
    storage: Object.freeze({ ...scope("me"), shared: scope("shared") }),
    ask: (prompt) => call("ask", { prompt: String(prompt) }),
  });
})();`;

const tag = `<script>${bridge}</script>`;

/** The page with the bridge first, before any of its own scripts. */
export function withBridge(html: string): string {
  const head = /<head(\s[^>]*)?>/i.exec(html);
  if (head) {
    const end = head.index + head[0].length;
    return `${html.slice(0, end)}${tag}${html.slice(end)}`;
  }
  const doctype = /^\s*<!doctype[^>]*>/i.exec(html);
  const end = doctype ? doctype[0].length : 0;
  return `${html.slice(0, end)}${tag}${html.slice(end)}`;
}
