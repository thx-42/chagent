import { config } from "zod";

// Evaluated before any schema of this package: zod must not probe `eval`,
// which the web app's content security policy forbids (the service worker
// shares these schemas, so the app's own early setting is not enough).
config({ jitless: true });
