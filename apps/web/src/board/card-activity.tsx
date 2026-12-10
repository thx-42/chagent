import type {
  CardActivity as Activity,
  CardAssignee,
  OrgGroup,
  SidebarMember,
} from "@felis/shared";
import { useTranslation } from "react-i18next";
import { Streamdown } from "streamdown";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { markdownRehypePlugins } from "../chat/markdown-plugins.ts";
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
    <div className="streamdown mt-0.5 min-w-0 text-sm">
      <Streamdown rehypePlugins={markdownRehypePlugins} mode="static" skipHtml>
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
    <section className="flex flex-col gap-3">
      <h3 className="eyebrow">{t("board.card.activity.title")}</h3>
      {activity.length === 0 ? (
        <p className="t3 text-[13px]">{t("board.card.activity.empty")}</p>
      ) : (
        <ol className="grid list-none gap-3 text-sm">
          {activity.map((entry) => {
            if (entry.kind !== "comment") {
              return (
                <li
                  key={entry.id}
                  className="t3 flex gap-2 pl-[34px] text-[12.5px]"
                >
                  <span
                    aria-hidden="true"
                    className="mt-[7px] size-1.5 flex-none rounded-full bg-line-2"
                  />
                  <span>{lineOf(entry)}</span>
                </li>
              );
            }
            const member = members.find(
              (candidate) => candidate.id === entry.memberId,
            );
            return (
              <li key={entry.id} className="flex gap-3">
                <MemberAvatar member={member} size={26} />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-baseline gap-2">
                    <span className="text-[13px] font-semibold">
                      {nameOf(entry.memberId)}
                    </span>
                    <time dateTime={entry.at} className="t3 text-xs">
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
