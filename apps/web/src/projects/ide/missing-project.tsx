import { errorText } from "../../settings/errors.ts";
import type { useProjects } from "../queries.ts";

/** No project yet: the list loads, or its error. */
export function MissingProject({
  projects,
}: {
  projects: ReturnType<typeof useProjects>;
}) {
  return projects.isError ? (
    <p role="alert" className="p-6 text-sm text-danger">
      {errorText(projects.error)}
    </p>
  ) : null;
}
