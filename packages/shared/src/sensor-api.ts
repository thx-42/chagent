import { z } from "zod";
import {
  caldavSensorConfigSchema,
  gmailSensorConfigSchema,
  imapSensorConfigSchema,
  webhookSensorConfigSchema,
} from "./sensor.ts";

/** A secret typed by a human, on its way to the vault; never stored as is. */
const inputSecret = z.string().min(1);

/** An IMAP sensor as a human saves it: the password may stay in the vault. */
const imapSensorInputSchema = imapSensorConfigSchema
  .omit({ password: true })
  .extend({ password: inputSecret.optional() });

/** A CalDAV calendar as a human saves it: same rule as IMAP; Google is kept. */
const caldavSensorInputSchema = caldavSensorConfigSchema
  .omit({ password: true, google: true })
  .extend({ password: inputSecret.optional() });

/** A Gmail inbox is only renamed or re-timed here: signing in is Google's. */
const gmailSensorInputSchema = gmailSensorConfigSchema.omit({
  password: true,
  google: true,
});

/** A webhook as a human saves it: without a secret, one is generated. */
const webhookSensorInputSchema = webhookSensorConfigSchema
  .omit({ secret: true })
  .extend({ secret: inputSecret.optional() });

/** Creating or changing a sensor; the secret is plain here and goes to the vault. */
export const saveSensorSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  config: z.discriminatedUnion("kind", [
    imapSensorInputSchema,
    caldavSensorInputSchema,
    gmailSensorInputSchema,
    webhookSensorInputSchema,
  ]),
});

const imapSensorViewSchema = imapSensorConfigSchema.omit({ password: true });
const caldavSensorViewSchema = caldavSensorConfigSchema
  .omit({ password: true, google: true })
  .extend({ google: z.object({ clientId: z.string() }).optional() });
const gmailSensorViewSchema = gmailSensorConfigSchema
  .omit({ password: true, google: true })
  .extend({ google: z.object({ clientId: z.string() }) });
const webhookSensorViewSchema = webhookSensorConfigSchema.omit({
  secret: true,
});

/** What a sensor's config looks like once its secret is out of it. */
export const sensorViewConfigSchema = z.discriminatedUnion("kind", [
  imapSensorViewSchema,
  caldavSensorViewSchema,
  gmailSensorViewSchema,
  webhookSensorViewSchema,
]);

export const sensorViewSchema = z.object({
  id: z.string(),
  name: z.string(),
  kind: z.enum(["imap", "caldav", "gmail", "webhook"]),
  config: sensorViewConfigSchema,
  error: z.string().nullable(),
  checkedAt: z.iso.datetime().nullable(),
});

/** The webhook's address and secret, shown once when the sensor is created. */
export const sensorHookSchema = z.object({
  url: z.string(),
  secret: z.string(),
});

/** A created sensor, with the webhook details only at creation time. */
export const sensorCreatedSchema = sensorViewSchema.extend({
  hook: sensorHookSchema.optional(),
});

export const sensorsSchema = z.object({
  sensors: z.array(sensorViewSchema),
});

/** Connecting Google Calendar: the human's own OAuth client (D-103). */
export const googleCalendarStartSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  user: z.email().max(320),
  calendar: z.string().trim().max(200).optional(),
  clientId: z.string().trim().min(1).max(300),
  clientSecret: inputSecret.max(300),
});

/** Connecting Gmail: the same OAuth client as the calendar's (D-130). */
export const googleGmailStartSchema = z.strictObject({
  name: z.string().trim().min(1).max(80),
  user: z.email().max(320),
  clientId: z.string().trim().min(1).max(300),
  clientSecret: inputSecret.max(300),
});

/** Where the browser goes to sign in with Google. */
export const googleCalendarStartedSchema = z.object({ url: z.url() });

export type GoogleCalendarStart = z.infer<typeof googleCalendarStartSchema>;
export type GoogleGmailStart = z.infer<typeof googleGmailStartSchema>;
export type SaveSensor = z.infer<typeof saveSensorSchema>;
export type SensorViewConfig = z.infer<typeof sensorViewConfigSchema>;
export type SensorView = z.infer<typeof sensorViewSchema>;
export type SensorHook = z.infer<typeof sensorHookSchema>;
