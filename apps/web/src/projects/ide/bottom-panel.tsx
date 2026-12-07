import { useState } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../../lib/cn.ts";
import { Icon, paths } from "./icons.tsx";
import { terminalTheme } from "./terminal-theme.ts";
import { TerminalView } from "./terminal-view.tsx";

type Ids = { workspaceId: string; projectId: string };

/** The open terminals, the one shown and whether the panel is unfolded. */
function useTerminals() {
  const [open, setOpen] = useState(false);
  const [terminals, setTerminals] = useState<number[]>([]);
  const [current, setCurrent] = useState(0);
  const [counter, setCounter] = useState(0);
  const add = () => {
    const id = counter + 1;
    setCounter(id);
    setTerminals((old) => [...old, id]);
    setCurrent(id);
    setOpen(true);
  };
  const close = (id: number) => {
    const rest = terminals.filter((entry) => entry !== id);
    setTerminals(rest);
    if (current === id) setCurrent(rest[rest.length - 1] ?? 0);
    if (rest.length === 0) setOpen(false);
  };
  const toggle = () => {
    if (open) setOpen(false);
    else if (terminals.length === 0) add();
    else setOpen(true);
  };
  return { open, terminals, current, setCurrent, add, close, toggle };
}

function PanelHeader({
  open,
  onToggle,
  onAdd,
}: {
  open: boolean;
  onToggle: () => void;
  onAdd: () => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <div className="flex h-[34px] flex-none items-center gap-5 border-b border-line px-3.5 text-[13px]">
      <button
        type="button"
        className="flex h-[34px] items-center font-medium text-ink shadow-[inset_0_-2px_0_var(--accent)]"
        onClick={onToggle}
      >
        {t("ide.terminal.title")}
      </button>
      {(["problems", "ports"] as const).map((name) => (
        <button
          key={name}
          type="button"
          disabled
          title={t("ide.soon")}
          className="t3 flex items-center"
        >
          {t(`ide.terminal.${name}`)}
        </button>
      ))}
      <span className="flex-1" />
      <button
        type="button"
        className="icon-btn size-6"
        aria-label={t("ide.terminal.new")}
        onClick={onAdd}
      >
        <Icon d="M12 5v14M5 12h14" />
      </button>
      <button
        type="button"
        className="icon-btn size-6"
        aria-label={t(open ? "ide.terminal.collapse" : "ide.terminal.expand")}
        onClick={onToggle}
      >
        <Icon d={open ? paths.down : "M7 14l5-5 5 5"} />
      </button>
    </div>
  );
}

function TerminalTab({
  id,
  current,
  onSelect,
  onClose,
}: {
  id: number;
  current: boolean;
  onSelect: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation("projects");
  return (
    <span
      className={cn(
        "flex h-[22px] items-center gap-1.5 rounded-xs px-2 text-xs",
        current ? "bg-hover text-ink" : "t3",
      )}
    >
      <button type="button" onClick={onSelect}>
        {t("ide.terminal.name", { n: id })}
      </button>
      <button
        type="button"
        className="flex"
        aria-label={t("ide.terminal.close", { n: id })}
        onClick={onClose}
      >
        <Icon d={paths.close} size={12} />
      </button>
    </span>
  );
}

/** The 220 px panel under the editor (D-140): terminals now, problems and ports later. */
export function BottomPanel({ workspaceId, projectId }: Ids) {
  const state = useTerminals();
  return (
    <section
      className={cn(
        "flex flex-none flex-col border-t border-line",
        state.open ? "h-[220px]" : "h-[34px]",
      )}
    >
      <PanelHeader
        open={state.open}
        onToggle={state.toggle}
        onAdd={state.add}
      />
      <div
        className={cn("flex min-h-0 flex-1 flex-col", !state.open && "hidden")}
        style={{ background: terminalTheme.background }}
      >
        <div className="flex h-8 flex-none items-center gap-1 px-2.5">
          {state.terminals.map((id) => (
            <TerminalTab
              key={id}
              id={id}
              current={id === state.current}
              onSelect={() => state.setCurrent(id)}
              onClose={() => state.close(id)}
            />
          ))}
        </div>
        {state.terminals.map((id) => (
          <TerminalView
            key={id}
            workspaceId={workspaceId}
            projectId={projectId}
            visible={id === state.current}
          />
        ))}
      </div>
    </section>
  );
}
