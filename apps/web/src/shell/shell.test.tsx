import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AppShell } from "./app-shell.tsx";
import { Rail } from "./rail.tsx";

describe("Rail", () => {
  it("shows the given workspaces and marks only the active one", () => {
    const html = renderToStaticMarkup(
      <Rail
        workspaces={[
          { id: "maison", name: "Maison" },
          { id: "boulot", name: "Boulot" },
        ]}
        activeWorkspaceId="boulot"
      />,
    );

    expect(html).toContain("Maison");
    expect(html).toContain("Boulot");
    expect(html).toContain('aria-label="Agents"');
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-label="Boulot"[^>]*aria-current="page"/);
  });
});

describe("AppShell", () => {
  it("places rail, sidebar, main, members and tab bar in order", () => {
    const html = renderToStaticMarkup(
      <AppShell
        rail={<nav>RAIL</nav>}
        sidebar={<nav>SIDEBAR</nav>}
        main={<main>MAIN</main>}
        members={<div>MEMBERS</div>}
        tabBar={<nav>TABS</nav>}
      />,
    );

    expect(html).toContain('aria-label="Membres"');
    expect(html.indexOf("RAIL")).toBeLessThan(html.indexOf("SIDEBAR"));
    expect(html.indexOf("SIDEBAR")).toBeLessThan(html.indexOf("MAIN"));
    expect(html.indexOf("MAIN")).toBeLessThan(html.indexOf("MEMBERS"));
    expect(html.indexOf("MEMBERS")).toBeLessThan(html.indexOf("TABS"));
  });
});
