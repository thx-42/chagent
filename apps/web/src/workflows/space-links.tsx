import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";

/** The workflow icon: a stack of three linked squares, as in the mockup. */
const workflowsIcon =
  "M3 1h6v3H3z M5 4h2v1H5z M3 5h6v2H3z M5 7h2v1H5z M3 8h6v3H3z";

/** The workspace's spaces above its rooms; workflows for now. */
export function SpaceLinks({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("rooms");
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const current = pathname === `/w/${workspaceId}/workflows`;
  return (
    <nav aria-label={t("spaces.label")} className="mb-3 flex flex-col gap-1">
      <Link
        to="/w/$workspaceId/workflows"
        params={{ workspaceId }}
        aria-current={current ? "page" : undefined}
        className="flex items-center gap-2 rounded-sm border border-transparent px-2 py-2 text-sm font-semibold no-underline aria-[current=page]:border-accent aria-[current=page]:bg-accent-soft"
      >
        <svg
          viewBox="0 0 12 12"
          aria-hidden="true"
          shapeRendering="crispEdges"
          className="h-3 w-3 flex-none fill-current"
        >
          <path fillRule="evenodd" d={workflowsIcon} />
        </svg>
        {t("spaces.workflows")}
      </Link>
    </nav>
  );
}
