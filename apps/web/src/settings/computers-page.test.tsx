import { agentAppearanceSchema, type WorkspaceComputer } from "@chagent/shared";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";
import { pickableAgent } from "../picker/pickable.ts";
import { ComputersList } from "./computers-page.tsx";

const computer = (
  overrides: Partial<WorkspaceComputer>,
): WorkspaceComputer => ({
  id: "c1",
  name: null,
  number: 1,
  state: "running",
  holderAgentId: null,
  takenOver: false,
  lastUsedAt: 0,
  agentIds: [],
  ...overrides,
});

const actions = {
  screen: () => undefined,
  power: () => undefined,
  rename: () => undefined,
  remove: () => undefined,
  allow: () => undefined,
};

const names = new Map([
  ["a1", "Boby"],
  ["a2", "Eva"],
]);

test("a used computer names its holder and disables removal", () => {
  const html = renderToStaticMarkup(
    <ComputersList
      computers={[
        computer({ id: "c1", holderAgentId: "a1" }),
        computer({ id: "c2", number: 2 }),
      ]}
      waiting={["a2"]}
      agents={[]}
      agentName={(id) => names.get(id)}
      actions={actions}
    />,
  );
  expect(html).toContain("Libre");
  expect(html).toContain("Boby");
  expect(html).toContain("En attente : Eva");
  const [usedRow, freeRow] = html.split("</li>");
  expect(usedRow).toContain('disabled=""');
  expect(freeRow).toContain("Libre");
  expect(freeRow).not.toContain('disabled=""');
});

test("says which agents may use each computer", () => {
  const html = renderToStaticMarkup(
    <ComputersList
      computers={[computer({ agentIds: ["a2"] })]}
      waiting={[]}
      agents={[...names].map(([id, name]) =>
        pickableAgent(
          {
            name,
            handle: id,
            appearance: agentAppearanceSchema.parse({
              hue: 1,
              pattern: "solid",
            }),
          },
          id,
        ),
      )}
      agentName={(id) => names.get(id)}
      actions={actions}
    />,
  );
  const [boby, eva] = html.split('type="checkbox"').slice(1);
  expect(boby).not.toContain('checked=""');
  expect(eva).toContain('checked=""');
});
