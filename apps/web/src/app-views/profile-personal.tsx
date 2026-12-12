import type { SidebarMember } from "@felis/shared";
import { useTranslation } from "react-i18next";
import { useSidebar } from "./queries.ts";

/** What being someone's own agent changes, said where one meets it. */
export function PersonalNote({
  member,
  onOwner,
}: {
  member: SidebarMember;
  onOwner: (() => void) | undefined;
}) {
  const { t } = useTranslation("rooms");
  const key = member.theirs ? "theirs" : member.away ? "away" : "home";
  const owner = member.owner;
  return (
    <div className="flex flex-col gap-1.5">
      <p className="t3 text-xs">{t(`profileCard.personal.${key}`)}</p>
      {owner === undefined ? null : (
        <p className="text-sm">
          {t("profileCard.owner")}{" "}
          {onOwner === undefined ? (
            <span className="mono">@{owner.handle}</span>
          ) : (
            <button type="button" className="mono link" onClick={onOwner}>
              @{owner.handle}
            </button>
          )}
        </p>
      )}
      {member.theirs && member.answersOthers === false ? (
        <p className="t3 text-xs">{t("profileCard.ownerOnly")}</p>
      ) : null}
    </div>
  );
}

/** The owner of a personal agent, as a member of the workspace the card is in. */
export function useOwnerMember(
  member: SidebarMember,
  workspaceId: string | undefined,
) {
  const sidebar = useSidebar(workspaceId);
  return sidebar.data?.members.find(
    (entry) => entry.id === member.owner?.memberId,
  );
}
