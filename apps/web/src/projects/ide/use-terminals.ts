import { useCallback, useEffect, useRef, useState } from "react";

/** A terminal of the bottom panel: a numbered shell, or the « dev » one of « Lancer ». */
export type TerminalEntry = { id: number; label: number | "dev" };

/** What the bottom panel shows. */
export type PanelTab = "terminal" | "problems" | "ports";

/** Sends bytes to a terminal's shell; set while its socket is open. */
export type TerminalSender = (data: string) => void;

const CTRL_C = "\x03";

/** Keys typed by « Lancer » before the socket is open wait here. */
function useSenders() {
  const senders = useRef(new Map<number, TerminalSender>());
  const pending = useRef(new Map<number, string>());
  const send = useCallback((id: number, data: string) => {
    const sender = senders.current.get(id);
    if (sender) sender(data);
    else pending.current.set(id, (pending.current.get(id) ?? "") + data);
  }, []);
  const connected = useCallback((id: number, sender: TerminalSender | null) => {
    if (sender === null) {
      senders.current.delete(id);
      return;
    }
    senders.current.set(id, sender);
    const waiting = pending.current.get(id);
    pending.current.delete(id);
    if (waiting !== undefined) sender(waiting);
  }, []);
  const forget = useCallback((id: number) => {
    senders.current.delete(id);
    pending.current.delete(id);
  }, []);
  return { send, connected, forget };
}

/** The list of terminals; numbered shells count apart from « dev ». */
function useTerminalList() {
  const [terminals, setTerminals] = useState<TerminalEntry[]>([]);
  const ids = useRef({ next: 0, shells: 0 });
  const append = (label?: "dev"): number => {
    ids.current.next += 1;
    const id = ids.current.next;
    if (label === undefined) ids.current.shells += 1;
    const entry = { id, label: label ?? ids.current.shells };
    setTerminals((old) => [...old, entry]);
    return id;
  };
  return { terminals, setTerminals, append };
}

/**
 * The terminals of a running project, the one shown, the panel's tab and
 * whether it is unfolded. Everything is dropped when the project stops.
 */
export function useTerminals(running: boolean) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<PanelTab>("terminal");
  const [current, setCurrent] = useState(0);
  const { terminals, setTerminals, append } = useTerminalList();
  const { send, connected, forget } = useSenders();
  const dev = terminals.find((entry) => entry.label === "dev");

  useEffect(() => {
    if (running) return;
    setTerminals([]);
    setOpen(false);
  }, [running, setTerminals]);

  const add = (label?: "dev"): number => {
    const id = append(label);
    setCurrent(id);
    setTab("terminal");
    setOpen(true);
    return id;
  };
  const close = (id: number) => {
    forget(id);
    const rest = terminals.filter((entry) => entry.id !== id);
    setTerminals(rest);
    if (current === id) setCurrent(rest[rest.length - 1]?.id ?? 0);
    if (rest.length === 0 && tab === "terminal") setOpen(false);
  };
  /** Unfolds the panel on a tab, or folds it when that tab is already shown. */
  const toggle = (next: PanelTab) => {
    if (open && tab === next) return setOpen(false);
    setTab(next);
    if (next === "terminal" && terminals.length === 0) add();
    else setOpen(true);
  };
  /** Types the command in the « dev » terminal, opened if needed. */
  const run = (command: string) => {
    const id = dev?.id ?? add("dev");
    setCurrent(id);
    setTab("terminal");
    setOpen(true);
    send(id, `${command}\r`);
  };
  return {
    open,
    tab,
    terminals,
    current,
    running: dev !== undefined,
    setCurrent,
    add: () => add(),
    close,
    toggle,
    connected,
    run,
    stop: () => {
      if (dev) send(dev.id, CTRL_C);
    },
  };
}

export type Terminals = ReturnType<typeof useTerminals>;
