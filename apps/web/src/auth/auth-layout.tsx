import type { ReactNode } from "react";
import { CatAvatar } from "../avatar/cat-avatar.tsx";
import { Card } from "../ui/card.tsx";

/** Centered single-column layout shared by install, login and recovery. */
export function AuthLayout({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-bg p-4 text-ink">
      <div className="w-full max-w-sm">
        <header className="mb-6 flex items-center gap-3">
          <CatAvatar seed="chagent" kind="human" size={40} />
          <span className="font-mono text-lg font-semibold">chagent</span>
        </header>
        <Card className="flex flex-col gap-4">
          <h1 className="text-xl font-semibold">{title}</h1>
          {children}
        </Card>
      </div>
    </main>
  );
}
