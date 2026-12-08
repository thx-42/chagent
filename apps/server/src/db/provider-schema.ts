import { integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";
// Only read inside references(): the cycle with schema.ts is harmless.
import { workspace } from "./schema.ts";

export const provider = sqliteTable("provider", {
  id: text("id").primaryKey(),
  workspaceId: text("workspace_id")
    .notNull()
    .references(() => workspace.id, { onDelete: "cascade" }),
  preset: text("preset").notNull(),
  name: text("name").notNull(),
  baseUrl: text("base_url").notNull(),
  // Null for a ChatGPT subscription, whose login lives in its own folder (D-041).
  apiKeyRef: text("api_key_ref"),
  /** Tokens a calendar month may use; null means no cap (D-138). */
  monthlyTokenCap: integer("monthly_token_cap"),
  /** Dollars per million tokens, for an estimate only; null when unknown. */
  inputPricePerMillion: real("input_price_per_million"),
  outputPricePerMillion: real("output_price_per_million"),
});
