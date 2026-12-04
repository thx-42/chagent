import { expect, test } from "vitest";
import { a2uiMessages, plainLabel } from "./a2ui.ts";

test("removes Markdown marks from what is drawn as plain text", () => {
  expect(plainLabel("J’accepte **tout**, *vraiment* `ça`")).toBe(
    "J’accepte tout, vraiment ça",
  );
  expect(plainLabel("## [Japon](https://example.com) 2 * 3")).toBe(
    "Japon 2 * 3",
  );
});

test("keeps Markdown in a body text only", () => {
  const built = a2uiMessages(
    {
      kind: "ui",
      data: {},
      components: [
        { id: "root", component: "Text", text: "**gras**" },
        { id: "c", component: "Text", text: "**b**", variant: "caption" },
        { id: "t", component: "Tabs", tabs: [{ title: "**Un**", child: "c" }] },
      ],
    },
    { surfaceId: "s", catalogId: "c" },
  );
  expect(built[1]).toMatchObject({
    updateComponents: {
      components: [
        { text: "**gras**" },
        { text: "b" },
        { tabs: [{ title: "Un", child: "c" }] },
      ],
    },
  });
});
