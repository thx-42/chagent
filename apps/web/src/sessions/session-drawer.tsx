import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../ui/button.tsx";
import { SessionPanel } from "./session-panel.tsx";

/** Where there is no room for the column, the sessions open over the page. */
export function SessionDrawer({
  workspaceId,
  channelId,
  threadId,
}: {
  workspaceId: string;
  channelId: string;
  threadId: string;
}) {
  const { t } = useTranslation("chat");
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="secondary"
        className="lg:hidden"
        onClick={() => setOpen(true)}
      >
        {t("sessions.title")}
      </Button>
      {open ? (
        <dialog
          ref={(dialog) => {
            if (dialog && !dialog.open) dialog.showModal();
          }}
          onClose={(event) =>
            event.target === event.currentTarget && setOpen(false)
          }
          aria-label={t("sessions.title")}
          // Picking a session, the open one included, shows the page again.
          onClickCapture={(event) => {
            if ((event.target as Element).closest("a")) setOpen(false);
          }}
          className="pop m-0 ml-auto h-dvh max-h-dvh w-[min(92vw,360px)] overflow-y-auto text-ink backdrop:bg-bg/70"
        >
          <div className="flex justify-end p-2 pb-0">
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
              {t("sessions.close")}
            </Button>
          </div>
          <SessionPanel
            workspaceId={workspaceId}
            channelId={channelId}
            threadId={threadId}
          />
        </dialog>
      ) : null}
    </>
  );
}
