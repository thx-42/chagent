import type { RegistryDraft } from "@chagent/shared";

export type CatalogTabProps = {
  workspaceId: string;
  /** A registry server was chosen: the custom form opens, prefilled. */
  onDraft: (draft: RegistryDraft) => void;
};

export function CatalogTab(_props: CatalogTabProps) {
  return null;
}
