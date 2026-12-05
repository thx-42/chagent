import { z } from "zod";
import { zodShape } from "./mcp-specs.ts";
import { type ToolSpec, type ToolsOf, toolsFor } from "./tools.ts";

function asJsonSchema(spec: ToolSpec): unknown {
  return spec.inputSchema instanceof z.ZodType
    ? z.toJSONSchema(spec.inputSchema)
    : spec.inputSchema.jsonSchema;
}

/** The properties of a tool's input, as the Claude SDK declares them. */
export function shapeOf(spec: ToolSpec): Record<string, z.ZodType> {
  const schema = spec.inputSchema;
  if (schema instanceof z.ZodObject) return schema.shape;
  return schema instanceof z.ZodType ? {} : zodShape(schema.jsonSchema);
}

/** The same tools, as JSON Schema for a subscription CLI (D-040, D-041). */
export function cliToolSpecs(of: ToolsOf) {
  return Object.entries(toolsFor(of)).map(([name, spec]) => ({
    name,
    description: spec.description,
    inputSchema: asJsonSchema(spec),
  }));
}
