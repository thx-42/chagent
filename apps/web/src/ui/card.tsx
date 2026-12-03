import type { HTMLAttributes } from "react";
import { cn } from "../lib/cn.ts";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-md border border-line bg-surface p-4 shadow-hard",
        className,
      )}
      {...props}
    />
  );
}

export function CardTitle({
  className,
  ...props
}: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h2
      className={cn("font-sans text-lg font-semibold text-ink", className)}
      {...props}
    />
  );
}
