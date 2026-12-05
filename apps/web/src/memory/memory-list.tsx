import {
  type MemoryType,
  memoryTypes,
  type SidebarMember,
} from "@chagent/shared";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { fieldClass } from "../app-views/form-dialog.tsx";
import { errorText } from "../settings/errors.ts";
import { Button } from "../ui/button.tsx";
import { MemoryEntry } from "./memory-entry.tsx";
import { MemoryForm } from "./memory-form.tsx";
import { useMemories, useSaveMemory } from "./queries.ts";

/** One scope: its budget, its filter and its memories grouped by type. */
export function MemoryList({
  workspaceId,
  owner,
  title,
  members,
}: {
  workspaceId: string;
  owner: string | null;
  title: string;
  members: readonly SidebarMember[];
}) {
  const { t } = useTranslation(["rooms", "common"]);
  const memories = useMemories(workspaceId, owner);
  const save = useSaveMemory(workspaceId);
  const [adding, setAdding] = useState(false);
  const [filter, setFilter] = useState<MemoryType | "">("");
  const data = memories.data;
  const rows = data?.memories ?? [];
  const groups = memoryTypes
    .filter((type) => filter === "" || type === filter)
    .map((type) => ({ type, entries: rows.filter((row) => row.type === type) }))
    .filter((group) => group.entries.length > 0);
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-md font-semibold">{title}</h2>
        <Button variant="secondary" onClick={() => setAdding(true)}>
          {t("memory.add")}
        </Button>
      </div>
      {data ? (
        <label className="flex flex-col gap-1 text-sm">
          <span>
            {t("memory.budget", {
              used: data.usedTokens,
              budget: data.budgetTokens,
            })}
          </span>
          <progress
            className="h-1.5 w-full appearance-none overflow-hidden rounded-full bg-sunken [&::-moz-progress-bar]:bg-accent [&::-webkit-progress-bar]:bg-sunken [&::-webkit-progress-value]:bg-accent"
            value={data.usedTokens}
            max={data.budgetTokens}
          />
        </label>
      ) : null}
      <label className="flex items-center gap-2 text-sm">
        {t("memory.type")}
        <select
          className={`${fieldClass} w-auto`}
          value={filter}
          onChange={(event) =>
            setFilter(
              memoryTypes.find((entry) => entry === event.target.value) ?? "",
            )
          }
        >
          <option value="">{t("memory.allTypes")}</option>
          {memoryTypes.map((type) => (
            <option key={type} value={type}>
              {t(`memory.types.${type}`)}
            </option>
          ))}
        </select>
      </label>
      {adding ? (
        <MemoryForm
          ownerMemberId={owner}
          saving={save.isPending}
          onCancel={() => setAdding(false)}
          onSave={(input) =>
            save.mutate({ data: input }, { onSuccess: () => setAdding(false) })
          }
        />
      ) : null}
      {memories.error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(memories.error)}
        </p>
      ) : null}
      {save.error ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(save.error)}
        </p>
      ) : null}
      {data && groups.length === 0 ? (
        <p className="text-sm text-muted">{t("memory.empty")}</p>
      ) : null}
      {groups.map((group) => (
        <section key={group.type} className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold text-muted">
            {t(`memory.types.${group.type}`)}
          </h3>
          {group.entries.map((entry) => (
            <MemoryEntry
              key={entry.id}
              workspaceId={workspaceId}
              entry={entry}
              members={members}
            />
          ))}
        </section>
      ))}
    </div>
  );
}
