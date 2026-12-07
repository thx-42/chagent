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
        "input max-md:min-h-[var(--touch)] disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}
