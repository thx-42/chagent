import type { SidebarMember } from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { useSidebar } from "../app-views/queries.ts";
import { MemberAvatar } from "../avatar/member-avatar.tsx";
import { cn } from "../lib/cn.ts";
import { MemoryList } from "./memory-list.tsx";
import { useMemoryPreview } from "./queries.ts";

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

/** « Que voit l'agent ? » : its memory block as it enters the prompt. */
function Preview({
  workspaceId,
  agents,
  agent,
  onPick,
}: {
  workspaceId: string;
  agents: readonly SidebarMember[];
  agent: string;
  onPick: (id: string) => void;
}) {
  const { t } = useTranslation("rooms");
  const preview = useMemoryPreview(workspaceId, agent);
  return (
    <aside className="hidden w-80 flex-none flex-col gap-3 overflow-y-auto border-l border-line bg-bg p-4 lg:flex xl:w-96">
      <h2 className="text-md font-semibold">{t("memory.preview")}</h2>
      <label className="flex flex-col gap-1 text-sm">
        {t("memory.previewAgent")}
        <select
          className={fieldClass}
          value={agent}
          onChange={(event) => onPick(event.target.value)}
        >
          {agents.map((member) => (
            <option key={member.id} value={member.id}>
              {member.displayName}
            </option>
          ))}
        </select>
      </label>
      <pre className="overflow-x-hidden whitespace-pre-wrap break-words rounded-sm border border-line bg-sunken p-3 font-pixel text-xs">
        {preview.data?.text ?? ""}
      </pre>
    </aside>
  );
}

/** The workspace's memories: the shared one, each agent's, and what they see. */
export function MemoryTab({ workspaceId }: { workspaceId: string }) {
  const { t } = useTranslation("rooms");
  const members = useSidebar(workspaceId).data?.members ?? [];
  const agents = members.filter((member) => member.kind === "agent");
  const [owner, setOwner] = useState<string | null>(null);
  const [previewed, setPreviewed] = useState("");
  const shown = previewed || agents[0]?.id || "";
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
            onClick={() => {
              setOwner(member.id);
              setPreviewed(member.id);
            }}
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
      <Preview
        workspaceId={workspaceId}
        agents={agents}
        agent={shown}
        onPick={setPreviewed}
      />
    </div>
  );
}
