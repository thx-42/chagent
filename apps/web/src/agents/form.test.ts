import { agentAppearanceSchema, updateAgentSchema } from "@chagent/shared";
import { expect, test } from "vitest";
import { buildUpdateInput } from "./form.ts";

const appearance = agentAppearanceSchema.parse({ hue: 210, pattern: "patch" });

test("builds a PUT body that satisfies updateAgentSchema", () => {
  const body = buildUpdateInput({
    name: "  Miso  ",
    description: "  Un chat agent  ",
    provider: "deepseek",
    model: "deepseek-chat",
    body: "Tu es Miso.",
    appearance,
  });

  expect(body.name).toBe("Miso");
  expect(body.description).toBe("Un chat agent");
  expect(updateAgentSchema.safeParse(body).success).toBe(true);
});

test("rejects an empty name", () => {
  const body = buildUpdateInput({
    name: "   ",
    description: "",
    provider: "deepseek",
    model: "deepseek-chat",
    body: "",
    appearance,
  });
  expect(updateAgentSchema.safeParse(body).success).toBe(false);
});
