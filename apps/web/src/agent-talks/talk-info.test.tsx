import type { AgentTalk, SidebarMember } from "@chagent/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { TalkInfo } from "./talk-info.tsx";

const talk: AgentTalk = {
  threadId: "t1",
  agents: [
    { memberId: "a1", handle: "archi" },
    { memberId: "a2", handle: "pixel" },
  ],
  lastMessage: null,
  exchanges: 3,
  maxExchanges: 10,
};
const members: SidebarMember[] = [
  { id: "a1", kind: "agent", handle: "archi", displayName: "Archiviste" },
];

test("shows how far the exchange went and who talks, by name or handle", () => {
  const html = renderToStaticMarkup(
    <TalkInfo
      talk={talk}
      members={members}
      state={undefined}
      onStop={() => undefined}
      error={null}
    />,
  );
  expect(html).toContain("3/10");
  // A member's name when known, the handle otherwise, whatever the language.
  expect(html).toMatch(/Archiviste\b.*\bpixel\./);
  // Nothing running: nothing to stop.
  expect(html).toMatch(/<button[^>]*disabled/);
});
