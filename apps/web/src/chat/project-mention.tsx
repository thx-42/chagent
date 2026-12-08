import type { Project } from "@chagent/shared";
import { Link } from "@tanstack/react-router";
import type { Hashed } from "./card-mention.tsx";

/** What a message needs of a project to link it. */
export type NamedProject = Pick<Project, "id" | "name">;

export const projectScheme = "#project-";

/** The projects as # names, linked to their project (D-141). */
export function hashedProjects(projects: readonly NamedProject[]): Hashed[] {
  return projects.map((project) => ({
    name: project.name,
    href: `${projectScheme}${project.id}`,
  }));
}

/** A project named in a message: a chip that opens its IDE. */
export function ProjectMention({
  project,
  workspaceId,
}: {
  project: NamedProject;
  workspaceId: string;
}) {
  return (
    <Link
      to="/w/$workspaceId/projects/$projectId"
      params={{ workspaceId, projectId: project.id }}
      className="font-mono text-accent no-underline"
    >
      #{project.name}
    </Link>
  );
}
