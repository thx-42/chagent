import type { SidebarMember } from "@chagent/shared";
import { expect, test } from "vitest";
import { linkMentions } from "./mentions.tsx";

const members = [{ handle: "moka" }] as SidebarMember[];

test("known handles become links, unknown ones and code stay as written", () => {
  expect(linkMentions("Salut @moka et @inconnu, `@moka`", members)).toBe(
    "Salut [@moka](#mention-moka) et @inconnu, `@moka`",
  );
});
