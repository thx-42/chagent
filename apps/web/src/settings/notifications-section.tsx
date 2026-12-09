import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";
import {
  currentSubscription,
  disablePush,
  enablePush,
  pushSupported,
} from "../push/push-device.ts";
import { errorText } from "./errors.ts";
import { Section } from "./section.tsx";

function currentPermission(): NotificationPermission {
  return typeof Notification === "undefined"
    ? "denied"
    : Notification.permission;
}

function usePushToggle() {
  const [subscribed, setSubscribed] = useState<boolean>();
  const [pending, setPending] = useState(false);
  const [permission, setPermission] =
    useState<NotificationPermission>(currentPermission);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let mounted = true;
    currentSubscription()
      .then((subscription) => {
        if (mounted) setSubscribed(subscription !== null);
      })
      .catch((failure: unknown) => {
        if (!mounted) return;
        setSubscribed(false);
        setError(errorText(failure));
      });
    return () => {
      mounted = false;
    };
  }, []);

  async function toggle(): Promise<void> {
    setPending(true);
    setError(undefined);
    try {
      if (subscribed === true) await disablePush();
      else await enablePush();
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      const subscription = await currentSubscription().catch(
        (failure: unknown) => {
          setError(errorText(failure));
          return null;
        },
      );
      setSubscribed(subscription !== null);
      setPermission(currentPermission());
      setPending(false);
    }
  }

  return { subscribed, pending, permission, error, toggle };
}

export function NotificationsSection() {
  const { t } = useTranslation("settings");
  const supported = pushSupported();
  const { subscribed, pending, permission, error, toggle } = usePushToggle();
  return (
    <Section title={t("notifications.title")}>
      <div className="card flex flex-col gap-2 p-1.5">
        {supported ? (
          <label className="row min-h-14 cursor-pointer">
            <span className="flex-1 font-medium">
              {t("notifications.messages")}
            </span>
            <input
              type="checkbox"
              role="switch"
              className="peer sr-only"
              aria-checked={subscribed ?? false}
              checked={subscribed ?? false}
              disabled={subscribed === undefined || pending}
              onChange={() => void toggle()}
            />
            <span
              aria-hidden="true"
              className={cn(
                "switch peer-focus-visible:ring-2 peer-focus-visible:ring-accent peer-disabled:opacity-50",
                subscribed === true && "on",
              )}
            />
          </label>
        ) : (
          <p className="t3 p-2.5 text-sm">{t("notifications.unsupported")}</p>
        )}
        {supported && permission === "denied" ? (
          <p className="t3 px-2.5 pb-2 text-sm">{t("notifications.blocked")}</p>
        ) : null}
        {error === undefined ? null : (
          <p role="alert" className="px-2.5 pb-2 text-sm text-danger">
            {error}
          </p>
        )}
      </div>
    </Section>
  );
}
