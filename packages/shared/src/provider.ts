import { z } from "zod";

export const providerPresetSchema = z.enum([
  "opencode-go",
  "deepseek",
  "openai-compatible",
]);

export const providerNameSchema = z.string().regex(/^[a-z][a-z0-9-]{1,31}$/);

const baseUrlSchema = z.url({ protocol: /^https?$/ });

export const createProviderSchema = z
  .strictObject({
    preset: providerPresetSchema,
    name: providerNameSchema.optional(),
    baseUrl: baseUrlSchema.optional(),
    apiKey: z.string().min(1).max(500),
  })
  .superRefine((value, context) => {
    if (value.preset === "openai-compatible" && !value.baseUrl) {
      context.addIssue({
        code: "custom",
        path: ["baseUrl"],
        message: "required for openai-compatible",
      });
    }
    if (value.preset !== "openai-compatible" && value.baseUrl) {
      context.addIssue({
        code: "custom",
        path: ["baseUrl"],
        message: "only allowed for openai-compatible",
      });
    }
  })
  .transform((value) => ({ ...value, name: value.name ?? value.preset }));

export const providerSchema = z.strictObject({
  id: z.string(),
  preset: providerPresetSchema,
  name: providerNameSchema,
  baseUrl: z.string(),
  apiKeyRef: z.string(),
});

export const providerModelsSchema = z.object({ models: z.array(z.string()) });

export const providerTestSchema = z.object({
  ok: z.literal(true),
  models: z.array(z.string()),
});

export type ProviderPreset = z.infer<typeof providerPresetSchema>;
export type CreateProvider = z.infer<typeof createProviderSchema>;
export type Provider = z.infer<typeof providerSchema>;
export type ProviderModels = z.infer<typeof providerModelsSchema>;
export type ProviderTest = z.infer<typeof providerTestSchema>;
