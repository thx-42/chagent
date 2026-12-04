import type RFB from "@novnc/novnc";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { screenUrl } from "./queries.ts";

type Link = "connecting" | "live" | "closed";

/**
 * The computer's screen, live. Input reaches it only while the human holds
 * the computer (`control`).
 */
export function Screen(props: {
  agentId: string;
  control: boolean;
  className?: string;
}) {
  // A new key reconnects from scratch.
  const [attempt, setAttempt] = useState(0);
  return (
    <ScreenView
      key={attempt}
      {...props}
      onReconnect={() => setAttempt((value) => value + 1)}
    />
  );
}

function ScreenView({
  agentId,
  control,
  className = "",
  onReconnect,
}: {
  agentId: string;
  control: boolean;
  className?: string;
  onReconnect: () => void;
}) {
  const { t } = useTranslation("computer");
  const target = useRef<HTMLDivElement>(null);
  const rfb = useRef<RFB | undefined>(undefined);
  const [link, setLink] = useState<Link>("connecting");
  const controlRef = useRef(control);

  useEffect(() => {
    const node = target.current;
    if (node === null) return;
    let closed = false;
    // noVNC reads the browser when it loads: only once a screen is shown.
    import("@novnc/novnc")
      .then(({ default: Client }) => {
        if (closed) return;
        const client = new Client(node, screenUrl(agentId));
        client.scaleViewport = true;
        client.viewOnly = !controlRef.current;
        client.addEventListener("connect", () => setLink("live"));
        client.addEventListener("disconnect", () => setLink("closed"));
        rfb.current = client;
      })
      .catch(() => setLink("closed"));
    return () => {
      closed = true;
      rfb.current?.disconnect();
      rfb.current = undefined;
    };
  }, [agentId]);

  useEffect(() => {
    controlRef.current = control;
    if (rfb.current) rfb.current.viewOnly = !control;
  }, [control]);

  return (
    <div className={`relative bg-[#28333a] ${className}`}>
      <div ref={target} className="absolute inset-0" />
      {link === "live" ? null : (
        <div className="absolute inset-0 grid place-items-center text-sm text-[#dfe6e9]">
          {link === "connecting" ? (
            t("screen.connecting")
          ) : (
            <button type="button" className="underline" onClick={onReconnect}>
              {t("screen.reconnect")}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
