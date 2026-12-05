import type { WorkflowNodeType } from "@chagent/shared";
import { useTranslation } from "react-i18next";
import type { NodeFamily } from "./flow-model.ts";

export const NODE_LIBRARY_ID = "workflow-node-library";

const FAMILIES: readonly {
  family: NodeFamily;
  types: readonly WorkflowNodeType[];
}[] = [
  {
    family: "trigger",
    types: ["schedule", "mail", "webhook", "calendar", "manual"],
  },
  { family: "action", types: ["bash", "http", "mcp", "read_file"] },
  { family: "logic", types: ["if", "wait"] },
  { family: "ai", types: ["agent", "quarantine"] },
  { family: "output", types: ["message", "notify", "calendar_event"] },
];

/** Every node type, grouped by family; a click hands the type back to the canvas. */
export function NodeLibrary({
  onPick,
}: {
  onPick: (type: WorkflowNodeType) => void;
}) {
  const { t } = useTranslation("workflows");
  return (
    <section
      id={NODE_LIBRARY_ID}
      aria-label={t("library.title")}
      className="flow-library"
    >
      <h2 className="flow-library-title">{t("library.title")}</h2>
      {FAMILIES.map(({ family, types }) => (
        <div key={family} className="flow-library-family-block">
          <h3 className="flow-library-family">{t(`families.${family}`)}</h3>
          <ul>
            {types.map((type) => (
              <li key={type}>
                <button type="button" onClick={() => onPick(type)}>
                  <strong>{t(`titles.${type}`)}</strong>
                  <small>{t(`library.hints.${type}`)}</small>
                </button>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
