import type { ChagentDesktop, ThisMac } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";

/** « Ouvrir chagent à l'ouverture de session », for agents that work all day (D-202). */
export function OpenAtLoginRow({
  mac,
  bridge,
  onChanged,
}: {
  mac: ThisMac;
  bridge: ChagentDesktop;
  onChanged: (mac: ThisMac) => void;
}) {
  const { t } = useTranslation("settings");
  const [failed, setFailed] = useState(false);
  const change = (on: boolean) => {
    setFailed(false);
    bridge.setOpenAtLogin(on).then(onChanged, () => setFailed(true));
  };
  return (
    <div className="card flex flex-col gap-1 px-[22px] py-4">
      <label className="flex items-center gap-3 text-sm">
        <span className="flex flex-1 flex-col gap-0.5">
          <span>{t("mac.login.title")}</span>
          <span className="t3">{t("mac.login.hint")}</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          aria-label={t("mac.login.title")}
          aria-checked={mac.openAtLogin}
          className="peer sr-only"
          checked={mac.openAtLogin}
          onChange={(event) => change(event.target.checked)}
        />
        <span
          aria-hidden="true"
          className={cn(
            "switch peer-focus-visible:ring-2 peer-focus-visible:ring-accent",
            mac.openAtLogin && "on",
          )}
        />
      </label>
      {failed ? (
        <p role="alert" className="text-danger text-sm">
          {t("mac.login.failed")}
        </p>
      ) : null}
    </div>
  );
}
