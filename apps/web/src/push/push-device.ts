import {
  pushKeySchema,
  pushSubscriptionSchema,
  pushUnsubscribeSchema,
} from "@chagent/shared";
import { i18n } from "../i18n/i18n.ts";
import { api, apiVoid } from "../lib/api.ts";

export type PushErrorCode = "denied" | "unsupported";

/** A push failure whose message is ready for the human. */
export class PushError extends Error {
  readonly code: PushErrorCode;

  constructor(code: PushErrorCode, message: string) {
    super(message);
    this.name = "PushError";
    this.code = code;
  }
}

/** A base64url value (the VAPID key) as the bytes `subscribe()` expects. */
export function base64UrlToUint8Array(value: string): Uint8Array<ArrayBuffer> {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(base64 + padding);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function pushSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.serviceWorker !== "undefined" &&
    typeof globalThis.PushManager !== "undefined"
  );
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  if (registration === undefined) return null;
  return registration.pushManager.getSubscription();
}

function workerUrl(): string {
  return import.meta.env.DEV ? "/src/push/sw.ts" : "/sw.js";
}

async function requestPermission(): Promise<NotificationPermission> {
  try {
    return await Notification.requestPermission();
  } catch {
    throw new PushError("denied", i18n.t("settings:notifications.refused"));
  }
}

async function subscribed(
  registration: ServiceWorkerRegistration,
): Promise<PushSubscription> {
  const existing = await registration.pushManager.getSubscription();
  if (existing !== null) return existing;
  const key = await api("/api/push/key", pushKeySchema);
  return registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: base64UrlToUint8Array(key.publicKey),
  });
}

export async function enablePush(): Promise<void> {
  const unsupported = i18n.t("settings:notifications.unsupported");
  if (!pushSupported() || typeof Notification === "undefined") {
    throw new PushError("unsupported", unsupported);
  }
  if ((await requestPermission()) !== "granted") {
    throw new PushError("denied", i18n.t("settings:notifications.refused"));
  }
  const registration = await navigator.serviceWorker.register(workerUrl(), {
    type: "module",
    scope: "/",
  });
  await navigator.serviceWorker.ready;
  const subscription = await subscribed(registration);
  await apiVoid("/api/push/subscriptions", {
    method: "POST",
    body: pushSubscriptionSchema.parse(subscription.toJSON()),
  });
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription();
  if (subscription === null) return;
  await apiVoid("/api/push/subscriptions", {
    method: "DELETE",
    body: pushUnsubscribeSchema.parse({ endpoint: subscription.endpoint }),
  });
  await subscription.unsubscribe();
}
