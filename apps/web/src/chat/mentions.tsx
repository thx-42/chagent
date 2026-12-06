import type { SidebarMember } from "@chagent/shared";
import {
  type ComponentProps,
  createContext,
  useContext,
  useState,
} from "react";
import { ProfileCard } from "../app-views/profile-card.tsx";

type Known = { members: readonly SidebarMember[]; workspaceId: string };

const MentionsContext = createContext<Known | undefined>(undefined);

export const MentionsProvider = MentionsContext.Provider;

const scheme = "#mention-";

/** `@moka` written in a text becomes a link to its profile (code is left). */
export function linkMentions(text: string, members: readonly SidebarMember[]) {
  const handles = new Set(members.map((member) => member.handle));
  return text
    .split(/(```[\s\S]*?```|`[^`\n]*`)/)
    .map((part, index) =>
      index % 2 === 1
        ? part
        : part.replace(
            /(^|[^\w@/])@([a-z][a-z0-9_]{1,31})\b/g,
            (all, lead, h) =>
              handles.has(h) ? `${lead}[@${h}](${scheme}${h})` : all,
          ),
    )
    .join("");
}

/** A handle as a button opening the profile of who it names. */
export function MentionButton({ handle }: { handle: string }) {
  const known = useContext(MentionsContext);
  const [open, setOpen] = useState(false);
  const person = known?.members.find((member) => member.handle === handle);
  if (!known || !person) return <span>@{handle}</span>;
  return (
    <>
      <button
        type="button"
        onClick={(event) => {
          event.preventDefault();
          setOpen(true);
        }}
        className="cursor-pointer rounded-sm bg-accent-soft px-1 font-semibold text-accent"
      >
        @{handle}
      </button>
      {open ? (
        <ProfileCard
          member={person}
          workspaceId={known.workspaceId}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  );
}

/** Markdown links: a mention opens a profile, any other link stays a link. */
export function MarkdownLink({ href, children, ...rest }: ComponentProps<"a">) {
  if (typeof href === "string" && href.startsWith(scheme)) {
    return <MentionButton handle={href.slice(scheme.length)} />;
  }
  return (
    <a href={href} target="_blank" rel="noreferrer" {...rest}>
      {children}
    </a>
  );
}

export function useMembers(): readonly SidebarMember[] {
  return useContext(MentionsContext)?.members ?? [];
}

export function useWorkspaceId(): string | undefined {
  return useContext(MentionsContext)?.workspaceId;
}
