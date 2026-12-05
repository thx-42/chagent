import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import {
  forgetSafe,
  lockOnLeave,
  lockSafe,
  pingSafe,
  useSafeState,
} from "./queries.ts";
import { SafeOpen } from "./safe-open.tsx";
import { Unlock } from "./unlock.tsx";

const pingEveryMs = 30_000;

/**
 * Keeps the vault open while the human works in it: each click or key tells
 * the server, at most every 30 s. Leaving the space or the page locks it.
 */
function useOpenLife(open: boolean) {
  const queryClient = useQueryClient();
  const lastPing = useRef(0);
  useEffect(() => {
    if (!open) return;
    lastPing.current = Date.now();
    function active() {
      if (Date.now() - lastPing.current < pingEveryMs) return;
      lastPing.current = Date.now();
      void pingSafe(queryClient);
    }
    window.addEventListener("pointerdown", active);
    window.addEventListener("keydown", active);
    window.addEventListener("pagehide", lockOnLeave);
    return () => {
      window.removeEventListener("pointerdown", active);
      window.removeEventListener("keydown", active);
      window.removeEventListener("pagehide", lockOnLeave);
      void lockSafe(queryClient);
    };
  }, [open, queryClient]);
}

/** Seconds left before the vault locks itself; it locks at zero. */
function useCountdown(remainingMs: number | null, since: number) {
  const queryClient = useQueryClient();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const left = remainingMs === null ? 0 : remainingMs - (now - since);
  useEffect(() => {
    if (remainingMs !== null && left <= 0) forgetSafe(queryClient);
  }, [left, remainingMs, queryClient]);
  return Math.max(0, Math.ceil(left / 1000));
}

function LockBar({
  remainingMs,
  since,
}: {
  remainingMs: number | null;
  since: number;
}) {
  const { t } = useTranslation("safe");
  const queryClient = useQueryClient();
  const seconds = useCountdown(remainingMs, since);
  const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  return (
    <div className="flex items-center gap-2 text-sm">
      <span aria-hidden="true" className="size-2.5 rounded-full bg-ok" />
      <span className="text-muted">{t("open.locksIn", { clock })}</span>
      <Button
        variant="secondary"
        className="min-h-8 px-3"
        onClick={() => void lockSafe(queryClient)}
      >
        {t("open.lock")}
      </Button>
    </div>
  );
}

/** The vault space (D-097): locked until signed in again with a 2FA code. */
export function SafePage({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("safe");
  const state = useSafeState();
  const open = state.data?.unlocked === true;
  useOpenLife(open);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex flex-none flex-wrap items-center justify-between gap-4 border-b border-line bg-bg px-4 py-3">
        <h1 className="text-xl font-bold">{t("title")}</h1>
        {open && state.data ? (
          <LockBar
            remainingMs={state.data.remainingMs}
            since={state.dataUpdatedAt}
          />
        ) : null}
      </header>
      {state.data === undefined ? null : open ? (
        <SafeOpen workspaceId={workspaceId} />
      ) : (
        <Unlock state={state.data} />
      )}
    </div>
  );
}
