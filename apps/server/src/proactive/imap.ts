import type { ImapSensorConfig } from "@chagent/shared";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { AppError } from "../errors.ts";

export type MailAttachment = {
  filename: string;
  contentType: string;
  size: number;
};

export type Mail = {
  uid: number;
  messageId: string | null;
  from: string;
  to: string;
  subject: string;
  date: string | null;
  text: string;
  attachments: MailAttachment[];
};

/** Where the last check stopped. */
export type ImapState = { uidValidity: string; lastUid: number };

/** The config with its password already taken from the vault. */
export type ImapConnection = Omit<
  ImapSensorConfig,
  "password" | "kind" | "everyMinutes"
> & { password: string };

const defaultMax = 20;
const maxTextLength = 100_000;

function createClient(connection: ImapConnection): ImapFlow {
  return new ImapFlow({
    host: connection.host,
    port: connection.port,
    secure: connection.secure,
    auth: { user: connection.user, pass: connection.password },
    clientInfo: { name: "chagent" },
    // imapflow must never log: its traces can carry the password.
    logger: false,
  });
}

function unreachable(host: string, cause: unknown): AppError {
  return new AppError("IMAP_UNREACHABLE", "common:errors.imapUnreachable", {
    params: { host },
    cause,
  });
}

function isMissingMailbox(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "mailboxMissing" in error &&
    error.mailboxMissing === true
  );
}

function mailboxError(connection: ImapConnection, cause: unknown): AppError {
  if (isMissingMailbox(cause)) {
    return new AppError("IMAP_NO_MAILBOX", "common:errors.imapNoMailbox", {
      params: { mailbox: connection.mailbox },
      cause,
    });
  }
  return unreachable(connection.host, cause);
}

function addressesText(
  value: { text: string } | { text: string }[] | undefined,
): string {
  if (!value) {
    return "";
  }
  const addresses = Array.isArray(value) ? value : [value];
  return addresses.map((address) => address.text).join(", ");
}

async function parseMail(uid: number, source: Buffer): Promise<Mail> {
  const parsed = await simpleParser(source);
  return {
    uid,
    messageId: parsed.messageId ?? null,
    from: parsed.from?.text ?? "",
    to: addressesText(parsed.to),
    subject: parsed.subject ?? "",
    date: parsed.date ? parsed.date.toISOString() : null,
    text: (parsed.text ?? "").slice(0, maxTextLength),
    attachments: parsed.attachments.map((attachment) => ({
      filename: attachment.filename ?? "",
      contentType: attachment.contentType,
      size: attachment.size,
    })),
  };
}

async function readNewMails(
  client: ImapFlow,
  lastUid: number,
  max: number,
): Promise<Mail[]> {
  const mails: Mail[] = [];
  // A UID range such as `n:*` also returns the last message when it is older
  // than `n`, so every message is checked against `lastUid` as well.
  const range = `${lastUid + 1}:*`;
  for await (const message of client.fetch(
    range,
    { uid: true, source: true },
    { uid: true },
  )) {
    if (message.uid <= lastUid) {
      continue;
    }
    if (!message.source) {
      throw new Error("IMAP server returned a message without its source.");
    }
    mails.push(await parseMail(message.uid, message.source));
    if (mails.length >= max) {
      break;
    }
  }
  return mails;
}

async function openMailbox(
  client: ImapFlow,
  connection: ImapConnection,
): Promise<{ uidValidity: bigint; uidNext: number; exists: number }> {
  try {
    return await client.mailboxOpen(connection.mailbox);
  } catch (error) {
    throw mailboxError(connection, error);
  }
}

/**
 * New mails since `state`. Without a state, or when UIDVALIDITY changed, it only
 * records where the mailbox is now and returns no mail: old mails never trigger.
 * At most `max` mails (default 20), oldest first; the state then stops after the last one returned.
 */
export async function fetchNewMail(
  connection: ImapConnection,
  state: ImapState | null,
  options?: { max?: number },
): Promise<{ state: ImapState; mails: Mail[] }> {
  const max = options?.max ?? defaultMax;
  const client = createClient(connection);
  try {
    try {
      await client.connect();
    } catch (error) {
      throw unreachable(connection.host, error);
    }
    const mailbox = await openMailbox(client, connection);
    const uidValidity = String(mailbox.uidValidity);
    if (!state || state.uidValidity !== uidValidity) {
      // Only remember where the mailbox is; existing mails must never trigger.
      return {
        state: { uidValidity, lastUid: mailbox.uidNext - 1 },
        mails: [],
      };
    }
    const mails = await readNewMails(client, state.lastUid, max);
    const lastUid = mails.at(-1)?.uid ?? state.lastUid;
    return { state: { uidValidity, lastUid }, mails };
  } finally {
    // A failed connect leaves nothing to log out; calling it would hide the real error.
    if (client.usable) {
      await client.logout();
    }
  }
}

/** Connects and counts the mailbox's messages: the "Test" button. */
export async function testMailbox(
  connection: ImapConnection,
): Promise<{ messages: number }> {
  const client = createClient(connection);
  try {
    try {
      await client.connect();
    } catch (error) {
      throw unreachable(connection.host, error);
    }
    const mailbox = await openMailbox(client, connection);
    return { messages: mailbox.exists };
  } finally {
    if (client.usable) {
      await client.logout();
    }
  }
}
