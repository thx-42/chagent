import type {
  CardActivity as Activity,
  CardAssignee,
  OrgGroup,
  SidebarMember,
} from "@chagent/shared";
import { useTranslation } from "react-i18next";
import { Streamdown } from "streamdown";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { currentLocale } from "../i18n/i18n.ts";

function whenOf(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.valueOf())) return "";
  return new Intl.DateTimeFormat(currentLocale(), {
    dateStyle: "short",
    timeStyle: "short",
  }).format(date);
}

function CommentBody({ body }: { body: string }) {
  return (
    <div className="streamdown mt-1 min-w-0 text-sm">
      <Streamdown mode="static" skipHtml>
        {body}
      </Streamdown>
    </div>
  );
}

/** What happened to a card, oldest first: comments and short grey lines. */
export function CardActivity({
  activity,
  members,
  groups,
}: {
  activity: readonly Activity[];
  members: readonly SidebarMember[];
  groups: readonly OrgGroup[];
}) {
  const { t } = useTranslation("rooms");
  const someone = t("board.card.activity.someone");
  const nameOf = (memberId: string) =>
    members.find((entry) => entry.id === memberId)?.displayName ?? someone;
  const assigneeName = (target: CardAssignee) => {
    if (target.kind === "member") {
      return (
        members.find((entry) => entry.id === target.memberId)?.displayName ??
        someone
      );
    }
    return groups.find((entry) => entry.id === target.groupId)?.name ?? someone;
  };
  const lineOf = (entry: Activity): string => {
    const name = nameOf(entry.memberId);
    switch (entry.kind) {
      case "comment":
        return "";
      case "created":
        return t("board.card.activity.created", { name });
      case "moved":
        return t("board.card.activity.moved", {
          name,
          from: entry.from,
          to: entry.to,
        });
      case "assigned":
        return t("board.card.activity.assigned", {
          name,
          target: assigneeName(entry.assignee),
        });
      case "unassigned":
        return t("board.card.activity.unassigned", {
          name,
          target: assigneeName(entry.assignee),
        });
      case "archived":
        return t("board.card.activity.archived", { name });
      case "restored":
        return t("board.card.activity.restored", { name });
    }
  };
  return (
    <section className="mt-4 border-t border-line pt-3">
      <h3 className="text-sm font-bold">{t("board.card.activity.title")}</h3>
      {activity.length === 0 ? (
        <p className="mt-1 text-sm text-muted">
          {t("board.card.activity.empty")}
        </p>
      ) : (
        <ol className="mt-2 grid list-none gap-3 text-sm">
          {activity.map((entry) => {
            if (entry.kind !== "comment") {
              return (
                <li
                  key={entry.id}
                  className="ml-8 border-l-2 border-line pl-2 text-xs text-muted"
                >
                  {lineOf(entry)}
                </li>
              );
            }
            const member = members.find(
              (candidate) => candidate.id === entry.memberId,
            );
            return (
              <li key={entry.id} className="flex gap-2">
                <MemberAvatar member={member} size={24} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-baseline gap-2">
                    <span className="text-sm font-semibold">
                      {nameOf(entry.memberId)}
                    </span>
                    <time dateTime={entry.at} className="text-xs text-muted">
                      {whenOf(entry.at)}
                    </time>
                  </p>
                  <CommentBody body={entry.body} />
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
