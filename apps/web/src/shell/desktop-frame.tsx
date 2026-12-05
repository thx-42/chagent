import { type ReactNode, useEffect, useState } from "react";
import { CommandPalette } from "./command-palette.tsx";
import { commandHeld } from "./shortcut.ts";
import { TabStrip } from "./tab-strip.tsx";
import { TabsProvider } from "./use-tabs.tsx";

type Palette = "closed" | "here" | "newTab";

function Framed({ children }: { children: ReactNode }) {
  const [palette, setPalette] = useState<Palette>("closed");
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!commandHeld(event) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      setPalette((current) => (current === "closed" ? "here" : "closed"));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div className="flex h-dvh flex-col bg-bg text-ink">
      <TabStrip
        onSearch={() => setPalette("here")}
        onNewTab={() => setPalette("newTab")}
      />
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
      <CommandPalette
        open={palette !== "closed"}
        inNewTab={palette === "newTab"}
        onClose={() => setPalette("closed")}
      />
    </div>
  );
}

/** The app's frame: tabs and ⌘K, the same before and after the person is known. */
export function DesktopFrame({
  userId,
  children,
}: {
  userId: string | undefined;
  children: ReactNode;
}) {
  return (
    <TabsProvider userId={userId}>
      <Framed>{children}</Framed>
    </TabsProvider>
  );
}
