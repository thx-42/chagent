import type { InputHTMLAttributes } from "react";
import { cn } from "../lib/cn.ts";

export function Input({
  className,
  type = "text",
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      type={type}
      className={cn(
        "min-h-[var(--touch)] w-full rounded-md border border-line bg-sunken px-3 text-md text-ink placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
