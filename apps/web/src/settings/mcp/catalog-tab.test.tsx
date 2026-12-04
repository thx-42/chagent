import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { OfficialCard } from "./catalog-official.tsx";

const google = {
  id: "google",
  title: "Google Workspace",
  category: "work" as const,
  needs: "client" as const,
  added: false,
};

test("an official not added shows its services and an add button", () => {
  const html = renderToStaticMarkup(
    <OfficialCard official={google} onAdd={() => undefined} />,
  );
  expect(html).toContain("Gmail · Agenda · Drive");
  expect(html).toContain("Ajouter");
  expect(html).not.toContain("Ajouté");
});

test("an official already added shows no add button", () => {
  const html = renderToStaticMarkup(
    <OfficialCard
      official={{ ...google, added: true }}
      onAdd={() => undefined}
    />,
  );
  expect(html).toContain("Ajouté");
  expect(html).not.toContain(">Ajouter<");
});
