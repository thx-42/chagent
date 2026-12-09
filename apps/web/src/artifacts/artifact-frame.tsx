import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import {
  answerCall,
  bridgeCallSchema,
  failureOf,
  type PageProblem,
  pageProblemSchema,
} from "./bridge-host.ts";

/** What an artifact's page may do in its frame, as its policy says (D-120). */
const sandbox =
  "allow-scripts allow-forms allow-modals allow-downloads allow-popups allow-popups-to-escape-sandbox";

function viewerTheme(): "light" | "dark" {
  const chosen = document.documentElement.dataset.theme;
  if (chosen === "light" || chosen === "dark") return chosen;
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

/**
 * An artifact's page, and the other end of its bridge: storage calls go to
 * the server, or stay in this browser for a visitor's own data.
 */
export function ArtifactFrame({
  src,
  slug,
  title,
  signedIn,
  className = "",
  onProblem,
}: {
  src: string;
  slug: string;
  title: string;
  signedIn: boolean;
  className?: string;
  /** Told each error the page meets, for a human to hand to the agent. */
  onProblem?: (problem: PageProblem) => void;
}) {
  const { t } = useTranslation("artifacts");
  const frame = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    const listen = (event: MessageEvent) => {
      const page = frame.current?.contentWindow;
      if (!page || event.source !== page) return;
      const problem = pageProblemSchema.safeParse(event.data);
      if (problem.success) {
        onProblem?.(problem.data);
        return;
      }
      const call = bridgeCallSchema.safeParse(event.data);
      if (!call.success) return;
      const reply = (answer: { value?: unknown; error?: string }) =>
        page.postMessage(
          { chagent: "reply", id: call.data.id, ...answer },
          "*",
        );
      answerCall(slug, signedIn, call.data).then(
        (value) => reply({ value }),
        (error: unknown) =>
          reply({ error: failureOf(error) || t("bridge.failed") }),
      );
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [slug, signedIn, t, onProblem]);
  return (
    <iframe
      ref={frame}
      src={src}
      title={title}
      sandbox={sandbox}
      onLoad={() =>
        frame.current?.contentWindow?.postMessage(
          { chagent: "theme", theme: viewerTheme() },
          "*",
        )
      }
      className={`block h-full w-full border-0 bg-white ${className}`}
    />
  );
}
