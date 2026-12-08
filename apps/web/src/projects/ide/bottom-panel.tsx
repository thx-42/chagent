import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { Icon, paths } from "./icons.tsx";
import { PortsView } from "./ports-view.tsx";
import { ProblemsView } from "./problems-view.tsx";
import { useProjectPorts, useProjectProblems } from "./run-queries.ts";
import { terminalTheme } from "./terminal-theme.ts";
import { TerminalView } from "./terminal-view.tsx";
import type { PanelTab, TerminalEntry, Terminals } from "./use-terminals.ts";

type Ids = { workspaceId: string; projectId: string };

const activeTab = "font-medium text-ink shadow-[inset_0_-2px_0_var(--accent)]";

function HeaderTab({
  current,
  onClick,
  children,
}: {
  current: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={cn(
        "flex h-[34px] items-center gap-1.5",
        current ? activeTab : "t3",
      )}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function PanelHeader({
  state,
  hasPorts,
  problemCount,
}: {
  state: Terminals;
  hasPorts: boolean;
  /** Null until the first check. */
  problemCount: number | null;
}) {
  const { t } = useTranslation("projects");
  const shown = (tab: PanelTab) => state.open && state.tab === tab;
  return (
    <div className="flex h-[34px] flex-none items-center gap-5 border-b border-line px-3.5 text-[13px]">
      <HeaderTab
        current={shown("terminal")}
        onClick={() => state.toggle("terminal")}
      >
        {t("ide.terminal.title")}
      </HeaderTab>
      <HeaderTab
        current={shown("problems")}
        onClick={() => state.toggle("problems")}
      >
        {t("ide.terminal.problems")}
        {problemCount ? (
          <span className="num text-[11px] text-warn">{problemCount}</span>
        ) : null}
      </HeaderTab>
      <HeaderTab current={shown("ports")} onClick={() => state.toggle("ports")}>
        {t("ide.terminal.ports")}
        {hasPorts ? <span className="dot size-1.5" /> : null}
      </HeaderTab>
      <span className="flex-1" />
      <button
        type="button"
        className="icon-btn size-6"
        aria-label={t("ide.terminal.new")}
        onClick={state.add}
      >
        <Icon d={paths.plus} />
      </button>
      <button
        type="button"
        className="icon-btn size-6"
        aria-label={t(
          state.open ? "ide.terminal.collapse" : "ide.terminal.expand",
        )}
        onClick={() => state.toggle(state.tab)}
      >
        <Icon d={state.open ? paths.down : paths.up} />
      </button>
    </div>
  );
}

function TerminalTab({
  entry,
  current,
  running,
  onSelect,
  onClose,
}: {
  entry: TerminalEntry;
  current: boolean;
  running: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("projects");
  const name =
    entry.label === "dev"
      ? t("ide.terminal.dev")
      : t("ide.terminal.name", { n: entry.label });
  return (
    <span
      className={cn(
        "flex h-[22px] items-center gap-1.5 rounded-xs px-2 text-xs",
        current ? "bg-hover text-ink" : "t3",
      )}
    >
      {running ? <span className="dot size-1.5" /> : null}
      <button type="button" onClick={onSelect}>
        {name}
      </button>
      <button
        type="button"
        className="flex"
        aria-label={t("ide.terminal.close", {
          n: entry.label === "dev" ? name : entry.label,
        })}
        onClick={onClose}
      >
        <Icon d={paths.close} size={12} />
      </button>
    </span>
  );
}

/** The terminals; they stay mounted (and connected) while the ports are shown. */
function TerminalsView({
  ids,
  state,
  visible,
}: {
  ids: Ids;
  state: Terminals;
  visible: boolean;
}) {
  return (
    <div className={cn("flex min-h-0 flex-1 flex-col", !visible && "hidden")}>
      <div className="flex h-8 flex-none items-center gap-1 px-2.5">
        {state.terminals.map((entry) => (
          <TerminalTab
            key={entry.id}
            entry={entry}
            current={entry.id === state.current}
            running={entry.label === "dev"}
            onSelect={() => state.setCurrent(entry.id)}
            onClose={() => state.close(entry.id)}
          />
        ))}
      </div>
      {state.terminals.map((entry) => (
        <TerminalView
          key={entry.id}
          workspaceId={ids.workspaceId}
          projectId={ids.projectId}
          visible={entry.id === state.current}
          onConnected={(sender) => state.connected(entry.id, sender)}
        />
      ))}
    </div>
  );
}

/** The 220 px panel under the editor (D-140): terminals, problems and ports. */
export function BottomPanel({
  workspaceId,
  projectId,
  terminals: state,
  onOpen,
}: Ids & {
  terminals: Terminals;
  onOpen: (path: string, line: number, column: number) => void;
}) {
  const portsShown = state.open && state.tab === "ports";
  const ports = useProjectPorts(workspaceId, projectId, portsShown);
  const problems = useProjectProblems(workspaceId, projectId);
  return (
    <section
      className={cn(
        "flex flex-none flex-col border-t border-line",
        state.open ? "h-[220px]" : "h-[34px]",
      )}
    >
      <PanelHeader
        state={state}
        hasPorts={(ports.data?.ports.length ?? 0) > 0}
        problemCount={problems.data?.problems.length ?? null}
      />
      <div
        className={cn("flex min-h-0 flex-1 flex-col", !state.open && "hidden")}
        style={
          state.tab === "terminal"
            ? { background: terminalTheme.background }
            : undefined
        }
      >
        <TerminalsView
          ids={{ workspaceId, projectId }}
          state={state}
          visible={state.tab === "terminal"}
        />
        {state.open && state.tab === "problems" ? (
          <ProblemsView problems={problems} onOpen={onOpen} />
        ) : null}
        {portsShown ? <PortsView ports={ports} /> : null}
      </div>
    </section>
  );
}
