import { AsyncLocalStorage } from "node:async_hooks";

/**
 * The turn a call is made in, aborted when the person stops it: a command still
 * running on a machine is then killed there, not just no longer awaited.
 */
export const turnSignal = new AsyncLocalStorage<AbortSignal>();
