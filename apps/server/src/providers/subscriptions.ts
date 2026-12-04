import { join } from "node:path";

/** Where a subscription keeps its CLI's files: never mounted in a computer. */
export function subscriptionDir(dataDir: string, providerId: string): string {
  return join(dataDir, "subscriptions", providerId);
}
