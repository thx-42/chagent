import type { SidebarMember } from "@chagent/shared";
import { agentAppearanceSchema } from "@chagent/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { MembersList } from "./members-list.tsx";

const members: SidebarMember[] = [
  { id: "h1", kind: "human", handle: "teo", displayName: "Teo" },
  {
    id: "a1",
    kind: "agent",
    handle: "mimi",
    displayName: "Mimi",
    appearance: agentAppearanceSchema.parse({ hue: 40, pattern: "stripes" }),
    description: "Une assistante",
  },
];

test("groups humans before agents and marks agents", () => {
  const html = renderToStaticMarkup(<MembersList members={members} />);
  expect(html.indexOf("Humains")).toBeLessThan(html.indexOf("Teo"));
  expect(html.indexOf("Teo")).toBeLessThan(html.indexOf("Agents"));
  expect(html.indexOf("Agents")).toBeLessThan(html.indexOf("Mimi"));
  expect(html).toContain("AGENT");
  expect(html).not.toContain("HUMAIN");
});

test("says when there is no member", () => {
  const html = renderToStaticMarkup(<MembersList members={[]} />);
  expect(html).toContain("Aucun membre");
});
