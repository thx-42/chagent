import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { useCodeMode } from "../settings/features-queries.ts";
import { sideHeadingClass, sideLinkClass } from "../ui/woven.ts";
import { useHiddenSpaces } from "./hidden-spaces.ts";
import { SpaceIcon, type SpaceKey } from "./space-icon.tsx";
import { SpacePins } from "./space-pins.tsx";

export type { SpaceKey } from "./space-icon.tsx";

export const spaces = [
  { key: "tasks", to: "/w/$workspaceId/tasks" },
  { key: "projects", to: "/w/$workspaceId/projects" },
  { key: "agenda", to: "/w/$workspaceId/agenda" },
  { key: "library", to: "/w/$workspaceId/library" },
  { key: "artifacts", to: "/w/$workspaceId/artifacts" },
  { key: "safe", to: "/w/$workspaceId/safe" },
  { key: "workflows", to: "/w/$workspaceId/workflows" },
  { key: "org", to: "/w/$workspaceId/org" },
] as const satisfies readonly { key: SpaceKey; to: string }[];

/** The workspace's spaces above its rooms; « ⋯ » hides or pins each. */
export function SpaceLinks({
  workspaceId,
  title,
  only,
}: {
  workspaceId: string;
  title?: string;
  /** The spaces offered; all of them by default. */
  only?: readonly SpaceKey[];
}) {
  const { t } = useTranslation("rooms");
  const hidden = useHiddenSpaces();
  // « Projets » is the code mode's: absent from a workspace that does not use it (D-184).
  const code = useCodeMode(workspaceId);
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const offered = spaces.filter(
    (space) =>
      (only?.includes(space.key) ?? true) && (space.key !== "projects" || code),
  );
  const heading = title ?? t("spaces.label");
  return (
    <section className="flex flex-col gap-1">
      <div className="flex items-center justify-between pr-1">
        <h3 className={sideHeadingClass}>{heading}</h3>
        <SpacePins keys={offered.map((space) => space.key)} />
      </div>
      <nav aria-label={heading} className="flex flex-col gap-px">
        {offered
          .filter((space) => !hidden.includes(space.key))
          .map((space) => (
            <Link
              key={space.key}
              to={space.to}
              params={{ workspaceId }}
              aria-current={
                pathname === space.to.replace("$workspaceId", workspaceId) ||
                (space.key === "org" &&
                  pathname === `/w/${workspaceId}/agent-talks`)
                  ? "page"
                  : undefined
              }
              className={sideLinkClass}
            >
              <SpaceIcon space={space.key} />
              {t(`spaces.${space.key}`)}
            </Link>
          ))}
      </nav>
    </section>
  );
}
