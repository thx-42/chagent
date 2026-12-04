import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { SkillEditorForm } from "./skill-editor.tsx";
import { SkillsList } from "./skills-page.tsx";

test("une liste vide montre l’aide", () => {
  const html = renderToStaticMarkup(
    <SkillsList skills={[]} onSelect={() => undefined} />,
  );
  expect(html).toContain(
    "Aucune skill. Une skill apprend une façon de faire à tous les agents du workspace ; on l’impose dans un message avec $nom.",
  );
});

test("un nom invalide bloque l’enregistrement et affiche l’aide", () => {
  const html = renderToStaticMarkup(
    <SkillEditorForm
      creating
      draft={{ name: "Mauvais Nom", description: "Une description", body: "" }}
      error={undefined}
      busy={false}
      onChange={() => undefined}
      onSave={() => undefined}
      onCancel={() => undefined}
      onDelete={undefined}
    />,
  );
  expect(html).toContain(
    "Minuscules, chiffres et tirets ; commence par une lettre.",
  );
  expect(html).toContain('disabled=""');
});
