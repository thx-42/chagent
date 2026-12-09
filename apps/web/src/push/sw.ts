/// <reference lib="webworker" />
import { type PushNotice, pushNoticeSchema } from "@chagent/shared";

declare const self: ServiceWorkerGlobalScope;

const noticeDataSchema = pushNoticeSchema.pick({ url: true, approval: true });

function noticeOf(event: PushEvent): PushNotice {
  const payload: unknown = event.data?.json();
  return pushNoticeSchema.parse(payload);
}

function dataOf(notification: Notification) {
  const data: unknown = notification.data;
  return noticeDataSchema.parse(data);
}

/**
 * Answers an approval from its button. The browser sends the session's cookie
 * with this same-origin request; if it does not go through, the app opens
 * on the thread instead, where the card is waiting.
 */
async function answer(
  toolCallId: string,
  decision: "allow" | "deny",
  url: string,
): Promise<void> {
  try {
    const response = await fetch(`/api/tool-calls/${toolCallId}/decision`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ decision }),
    });
    if (response.ok) return;
  } catch {
    // Offline or signed out: the thread is where to answer.
  }
  await reveal(url);
}

/** Focuses a window of the app and sends it to the notice's thread. */
async function reveal(url: string): Promise<void> {
  const clients = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  const client = clients.find(
    (entry): entry is WindowClient => "navigate" in entry,
  );
  if (client !== undefined) {
    await client.focus();
    await client.navigate(url);
    return;
  }
  await self.clients.openWindow(url);
}

self.addEventListener("push", (event) => {
  const notice = noticeOf(event);
  // Always shown: Safari refuses a push that shows nothing.
  event.waitUntil(
    self.registration.showNotification(notice.title, {
      body: notice.body,
      ...(notice.tag === undefined ? {} : { tag: notice.tag }),
      data: {
        url: notice.url,
        ...(notice.approval === undefined ? {} : { approval: notice.approval }),
      },
      // Where actions are not shown (Safari), the notification still opens the thread.
      ...(notice.approval === undefined
        ? {}
        : {
            actions: [
              { action: "allow", title: notice.approval.allow },
              { action: "deny", title: notice.approval.deny },
            ],
          }),
      icon: "/icon-512.png",
      badge: "/favicon.png",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  const { url, approval } = dataOf(event.notification);
  event.notification.close();
  if (
    approval !== undefined &&
    (event.action === "allow" || event.action === "deny")
  ) {
    event.waitUntil(answer(approval.toolCallId, event.action, url));
    return;
  }
  event.waitUntil(reveal(url));
});
