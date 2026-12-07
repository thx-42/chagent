import { MemberAvatar } from "../avatar/member-avatar.tsx";
import type { Pickable } from "./pickable.ts";

/** The face at the left, the name in the middle: how every picker shows one. */
export function Face({ one, size = 28 }: { one: Pickable; size?: number }) {
  return (
    <>
      <MemberAvatar member={one} size={size} />
      <span className="flex min-w-0 flex-1 flex-col text-left leading-tight">
        <span className="truncate text-sm font-semibold">
          {one.displayName}
        </span>
        <span className="truncate text-xs text-ink-3">
          {one.hint ?? `@${one.handle}`}
        </span>
      </span>
    </>
  );
}
