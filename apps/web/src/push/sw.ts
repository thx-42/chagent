/// <reference lib="webworker" />
import { type PushNotice, pushNoticeSchema } from "@chagent/shared";

declare const self: ServiceWorkerGlobalScope;

const noticeUrlSchema = pushNoticeSchema.pick({ url: true });

function noticeOf(event: PushEvent): PushNotice {
  const payload: unknown = event.data?.json();
  return pushNoticeSchema.parse(payload);
}

function urlOf(notification: Notification): string {
  const data: unknown = notification.data;
  return noticeUrlSchema.parse(data).url;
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
      data: { url: notice.url },
      icon: "/icon-512.png",
      badge: "/favicon.png",
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  const url = urlOf(event.notification);
  event.notification.close();
  event.waitUntil(reveal(url));
});
