import type { MemberStatus } from "@chagent/shared";
import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "../lib/cn.ts";

const colors: Record<MemberStatus, string> = {
  online: "bg-[#23a55a]",
  idle: "bg-[#f0b232]",
  dnd: "bg-[#f23f43]",
  offline: "bg-[#80848e]",
  working: "bg-[#5865f2]",
  computing: "bg-[#9b59f6]",
  waiting: "bg-[#f47b20]",
};

export function StatusDot({
  status,
  className,
}: {
  status: MemberStatus;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      data-status={status}
      className={cn(
        "block size-3 rounded-full border-2 border-surface",
        colors[status],
        className,
      )}
    />
  );
}

/** A photo with its status dot at the bottom right, as on Discord. */
export function WithStatus({
  status,
  children,
}: {
  status: MemberStatus | undefined;
  children: ReactNode;
}) {
  return (
    <span className="relative inline-flex flex-none">
      {children}
      {status === undefined ? null : (
        <StatusDot
          status={status}
          className="absolute -bottom-0.5 -right-0.5"
        />
      )}
    </span>
  );
}

/** The words for a status, to put under a pseudo. */
export function useStatusLabel() {
  const { t } = useTranslation("shell");
  return (status: MemberStatus) => t(`status.${status}`);
}
