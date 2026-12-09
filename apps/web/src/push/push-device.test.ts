// @vitest-environment happy-dom
import { afterEach, expect, test, vi } from "vitest";
import { base64UrlToUint8Array, pushSupported } from "./push-device.ts";

// A real VAPID public key: an uncompressed P-256 point.
const vapidKey =
  "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qUfzfkyZL4F5OzH5dvBE";

function setServiceWorker(value: unknown): void {
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value,
  });
}

afterEach(() => {
  Reflect.deleteProperty(navigator, "serviceWorker");
  vi.unstubAllGlobals();
});

test("decodes the VAPID key into its 65 bytes", () => {
  const bytes = base64UrlToUint8Array(vapidKey);
  expect(bytes).toHaveLength(65);
  expect(bytes[0]).toBe(4);
});

test("has no push without a service worker", () => {
  vi.stubGlobal("PushManager", {});
  setServiceWorker(undefined);
  expect(pushSupported()).toBe(false);
});

test("has no push without PushManager", () => {
  vi.stubGlobal("PushManager", undefined);
  setServiceWorker({});
  expect(pushSupported()).toBe(false);
});
