import type { SidebarMember } from "@chagent/shared";
import { expect, test } from "vitest";
import { linkMentions } from "./mentions.tsx";

const members = [{ handle: "moka" }] as SidebarMember[];

test("known handles become links, unknown ones and code stay as written", () => {
  expect(linkMentions("Salut @moka et @inconnu, `@moka`", members)).toBe(
    "Salut [@moka](#mention-moka) et @inconnu, `@moka`",
  );
});

test("a group's name becomes a link to it, even with a space, never inside a handle", () => {
  const groups = [
    {
      id: "g1",
      name: "Recherche",
      color: "blue" as const,
      chiefMemberId: "a",
      position: 0,
    },
    {
      id: "g2",
      name: "Nouveau groupe",
      color: "pink" as const,
      chiefMemberId: null,
      position: 1,
    },
  ];
  expect(
    linkMentions(
      "@Recherche et @Nouveau groupe, pas @Recherches ni @moka",
      members,
      groups,
    ),
  ).toBe(
    "[@Recherche](#group-g1) et [@Nouveau groupe](#group-g2), pas @Recherches ni [@moka](#mention-moka)",
  );
});
