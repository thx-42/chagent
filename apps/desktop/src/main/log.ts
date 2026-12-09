import { pino } from "pino";

/** The app's journal, in English, never with a token (D-194). */
export const logger = pino({ name: "chagent-desktop" });
