import { Link, useRouterState } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { sideHeadingClass } from "../ui/woven.ts";
import { useHiddenSpaces } from "./hidden-spaces.ts";
import { SpaceIcon, type SpaceKey } from "./space-icon.tsx";
import { SpacePins } from "./space-pins.tsx";

export type { SpaceKey } from "./space-icon.tsx";

export const spaces = [
  { key: "tasks", to: "/w/$workspaceId/tasks" },
  { key: "agenda", to: "/w/$workspaceId/agenda" },
  { key: "library", to: "/w/$workspaceId/library" },
  { key: "artifacts", to: "/w/$workspaceId/artifacts" },
  { key: "safe", to: "/w/$workspaceId/safe" },
  { key: "workflows", to: "/w/$workspaceId/workflows" },
  { key: "agentTalks", to: "/w/$workspaceId/agent-talks" },
  { key: "org", to: "/w/$workspaceId/org" },
] as const satisfies readonly { key: SpaceKey; to: string }[];

/** Tighter than a room's link: the spaces sit close together (D-132). */
const spaceLinkClass =
  "flex min-w-0 items-center gap-2 rounded-sm border border-transparent px-2 py-1 text-sm font-semibold no-underline hover:bg-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent aria-[current=page]:border-accent aria-[current=page]:bg-accent-soft aria-[current=page]:text-ink";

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
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  const offered = spaces.filter((space) => only?.includes(space.key) ?? true);
  const heading = title ?? t("spaces.label");
  return (
    <section className="flex flex-col gap-1">
      <div className="flex items-center justify-between pr-1">
        <h3 className={sideHeadingClass}>{heading}</h3>
        <SpacePins keys={offered.map((space) => space.key)} />
      </div>
      <nav aria-label={heading} className="flex flex-col">
        {offered
          .filter((space) => !hidden.includes(space.key))
          .map((space) => (
            <Link
              key={space.key}
              to={space.to}
              params={{ workspaceId }}
              aria-current={
                pathname === space.to.replace("$workspaceId", workspaceId)
                  ? "page"
                  : undefined
              }
              className={spaceLinkClass}
            >
              <SpaceIcon space={space.key} />
              {t(`spaces.${space.key}`)}
            </Link>
          ))}
      </nav>
    </section>
  );
}
