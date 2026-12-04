import { updateAgentSchema } from "@chagent/shared";
import { expect, test } from "vitest";
import { buildUpdateInput } from "./form.ts";

test("builds a PUT body that satisfies updateAgentSchema", () => {
  const body = buildUpdateInput({
    name: "  Miso  ",
    description: "  Un chat agent  ",
    provider: "deepseek",
    model: "deepseek-chat",
    body: "Tu es Miso.",
    hue: 210,
    pattern: "stripes",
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
    hue: 0,
    pattern: "solid",
  });
  expect(updateAgentSchema.safeParse(body).success).toBe(false);
});
