import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useSidebar } from "../app-views/queries.ts";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { cn } from "../lib/cn.ts";
import { MemoryList } from "./memory-list.tsx";

function ScopeButton(props: {
  selected: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={props.selected}
      onClick={props.onClick}
      className={cn(
        "flex w-full items-center gap-2 rounded-sm border border-line p-2 text-left text-sm font-semibold",
        props.selected && "border-accent bg-accent-soft",
      )}
    >
      {props.children}
    </button>
  );
}

/** The workspace's memories: the shared one and each agent's. */
export function MemoryTab({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("rooms");
  const members = useSidebar(workspaceId).data?.members ?? [];
  const agents = members.filter((member) => member.kind === "agent");
  const [owner, setOwner] = useState<string | null>(null);
  const current = agents.find((member) => member.id === owner);
  return (
    <div className="flex min-h-0 flex-1">
      <nav
        aria-label={t("memory.scopes")}
        className="flex w-44 flex-none flex-col gap-2 overflow-y-auto border-r border-line bg-bg p-3"
      >
        <ScopeButton selected={owner === null} onClick={() => setOwner(null)}>
          <span>
            {t("memory.shared")}
            <small className="block font-normal text-muted">
              {t("memory.sharedHint")}
            </small>
          </span>
        </ScopeButton>
        <h3 className="text-sm font-semibold">{t("memory.agents")}</h3>
        {agents.map((member) => (
          <ScopeButton
            key={member.id}
            selected={owner === member.id}
            onClick={() => setOwner(member.id)}
          >
            <MemberAvatar member={member} size={20} />
            {member.displayName}
          </ScopeButton>
        ))}
      </nav>
      <MemoryList
        key={owner ?? "shared"}
        workspaceId={workspaceId}
        owner={owner}
        members={members}
        title={
          owner === null
            ? t("memory.shared")
            : t("memory.of", { name: current?.displayName ?? "" })
        }
      />
    </div>
  );
}
