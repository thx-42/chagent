import type { Profile } from "@chagent/shared";
import { useQueryClient } from "@tanstack/react-query";

/** Applies a saved profile everywhere it is shown. */
export function useProfileSaved() {
  const queryClient = useQueryClient();
  return async (profile: Profile) => {
    queryClient.setQueryData(["me"], (me: { user: Profile } | undefined) =>
      me === undefined ? me : { ...me, user: profile },
    );
    await queryClient.invalidateQueries({ queryKey: ["me"] });
    await queryClient.invalidateQueries({ queryKey: ["sidebar"] });
  };
}
