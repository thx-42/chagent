import { useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useMe } from "../onboarding/queries.ts";
import { firstThread } from "./default-thread.ts";
import { useSidebar } from "./queries.ts";
import { RoomsView } from "./rooms-view.tsx";

function DesktopOpener({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation(["rooms", "common"]);
  const sidebar = useSidebar(workspaceId);
  const navigate = useNavigate();
  const router = useRouter();
  const first = firstThread(sidebar.data);
  const threadId = first?.threadId;

  useEffect(() => {
    if (threadId === undefined) return;
    if (!window.matchMedia("(min-width: 768px)").matches) return;
    // A click may already be leading elsewhere: it wins over this opening.
    if (router.latestLocation.pathname !== `/w/${workspaceId}`) return;
    void navigate({
      to: "/w/$workspaceId/t/$threadId",
      params: { workspaceId, threadId },
      replace: true,
    });
  }, [threadId, navigate, router, workspaceId]);

  return (
    <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-muted">
      {sidebar.data === undefined
        ? t("common:loading")
        : first === undefined
          ? t("home.empty")
          : t("home.opening")}
    </div>
  );
}

export function WorkspaceHome({ workspaceId }: { workspaceId: string }) {
  const me = useMe();
  const sidebar = useSidebar(workspaceId);
  return (
    <>
      <div className="hidden flex-1 md:flex">
        <DesktopOpener workspaceId={workspaceId} />
      </div>
      <div className="flex flex-1 flex-col md:hidden">
        <RoomsView
          workspaces={me.data?.workspaces ?? []}
          workspaceId={workspaceId}
          sidebar={sidebar.data}
        />
      </div>
    </>
  );
}
