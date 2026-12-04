import { config } from "zod";

// The content security policy forbids `eval`; without this, zod probes for it
// while the first schema is built. Must be imported before any schema.
config({ jitless: true });
