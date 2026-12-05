import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  currentSubscription,
  disablePush,
  enablePush,
  pushSupported,
} from "../push/push-device.ts";
import { Card, CardTitle } from "../ui/card.tsx";
import { errorText } from "./errors.ts";

function currentPermission(): NotificationPermission {
  return typeof Notification === "undefined"
    ? "denied"
    : Notification.permission;
}

export function NotificationsSection() {
  const { t } = useTranslation("settings");
  const supported = pushSupported();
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

  return (
    <Card className="flex flex-col gap-3">
      <CardTitle>{t("notifications.title")}</CardTitle>
      {supported ? (
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            role="switch"
            className="accent-accent"
            aria-checked={subscribed ?? false}
            checked={subscribed ?? false}
            disabled={subscribed === undefined || pending}
            onChange={() => void toggle()}
          />
          {t("notifications.messages")}
        </label>
      ) : (
        <p className="text-sm text-muted">{t("notifications.unsupported")}</p>
      )}
      {supported && permission === "denied" ? (
        <p className="text-sm text-muted">{t("notifications.blocked")}</p>
      ) : null}
      {error === undefined ? null : (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
    </Card>
  );
}
