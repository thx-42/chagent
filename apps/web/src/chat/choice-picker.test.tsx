import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { replyBody } from "./choice-picker.tsx";
import { Composer } from "./composer.tsx";

test("sends the ticked answers and the free reply together", () => {
  expect(replyBody(["Voyages", "Agenda"], " Et mes factures. ")).toBe(
    "Voyages, Agenda\n\nEt mes factures.",
  );
  expect(replyBody([], "Autre chose")).toBe("Autre chose");
  expect(replyBody(["Agenda"], "  ")).toBe("Agenda");
});

test("offers the answers on the input, which stays free", () => {
  const html = renderToStaticMarkup(
    <Composer
      label="Écrire à Moka"
      choices={{
        kind: "choices",
        question: "À quoi t’aider ?",
        options: ["Agenda"],
        multiple: true,
      }}
      onSend={async () => undefined}
    />,
  );
  expect(html).toContain('type="checkbox"');
  expect(html).toContain("Ou réponds avec tes mots…");
});
