import type { RegistryDraft } from "@chagent/shared";

export type CustomTabProps = {
  workspaceId: string;
  /** What the catalog prepared; absent for a blank form. */
  draft: RegistryDraft | undefined;
  onAdded: () => void;
};

export function CustomTab(_props: CustomTabProps) {
  return null;
}
