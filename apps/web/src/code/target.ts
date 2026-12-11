import type { Project, ProjectSession } from "@felis/shared";

/**
 * What the code space shows of a project: its figures, its own conversation,
 * or one of its sessions.
 */
export type Target =
  | { view: "overview"; project: Project; session: undefined }
  | { view: "chat"; project: Project; session: undefined }
  | { view: "session"; project: Project; session: ProjectSession };

/** Where one can go from the code space. */
export type CodeNav = {
  onOpen: (session: ProjectSession) => void;
  onProject: (project: Project) => void;
  onChat: (project: Project) => void;
  onNew: (project: Project) => void;
};
