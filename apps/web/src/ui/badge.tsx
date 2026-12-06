import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../lib/cn.ts";

const badgeVariants = cva(
  "inline-flex items-center rounded-sm border px-1.5 py-0.5 font-mono text-xs uppercase tracking-wide",
  {
    variants: {
      variant: {
        neutral: "border-line bg-sunken text-muted",
        agent: "border-accent bg-accent-soft text-accent",
        human: "border-human bg-human-soft text-human",
      },
      /** `tag` sits right beside a name, without weighing on it. */
      size: {
        default: "",
        tag: "flex-none px-1 py-0 text-[0.625rem] leading-4",
      },
    },
    defaultVariants: {
      variant: "neutral",
      size: "default",
    },
  },
);

export type BadgeProps = HTMLAttributes<HTMLSpanElement> &
  VariantProps<typeof badgeVariants>;

export function Badge({ className, variant, size, ...props }: BadgeProps) {
  return (
    <span
      className={cn(badgeVariants({ variant, size }), className)}
      {...props}
    />
  );
}
