import type { DetailedHTMLProps, HTMLAttributes } from "react";

type ToolbarProps = DetailedHTMLProps<
  HTMLAttributes<HTMLElement>,
  HTMLElement
> & { for?: string; level?: string };

type ToolbarTag =
  | "markdown-toolbar"
  | "md-header"
  | "md-bold"
  | "md-italic"
  | "md-strikethrough"
  | "md-unordered-list"
  | "md-ordered-list"
  | "md-task-list"
  | "md-quote"
  | "md-code"
  | "md-link";

declare module "react" {
  namespace JSX {
    interface IntrinsicElements extends Record<ToolbarTag, ToolbarProps> {}
  }
}
