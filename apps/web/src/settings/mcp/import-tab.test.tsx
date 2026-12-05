import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { ImportPreview } from "./import-tab.tsx";

test("the preview counts servers and secrets, then lists the servers", () => {
  const html = renderToStaticMarkup(
    <ImportPreview
      servers={[
        { name: "github", title: "GitHub", kind: "remote" },
        { name: "notes", title: "Notes", kind: "local" },
      ]}
      secrets={1}
      selected={["github"]}
      onToggle={() => undefined}
    />,
  );
  expect(html).toContain(
    "2 serveurs détectés · 1 secret à ranger dans le coffre",
  );
  expect(html).toContain("GitHub");
  expect(html).toContain("github");
});
