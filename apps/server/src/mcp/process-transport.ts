import {
  ReadBuffer,
  serializeMessage,
} from "@modelcontextprotocol/sdk/shared/stdio.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { JSONRPCMessage } from "@modelcontextprotocol/sdk/types.js";
import type {
  ProcessInput,
  ProcessListener,
} from "../computers/process-relay.ts";

const ERROR_TAIL_LENGTH = 4000;

/**
 * The SDK's view of an MCP server running in a computer: JSON-RPC lines over
 * the process relay.
 */
export class ProcessTransport implements Transport {
  readonly #open: (listener: ProcessListener) => Promise<ProcessInput>;
  readonly #readBuffer = new ReadBuffer();
  #input: ProcessInput | undefined;
  #started = false;
  #closed = false;
  #finished = false;
  #errorTail = "";

  onclose?: () => void;
  onerror?: (error: Error) => void;
  onmessage?: (message: JSONRPCMessage) => void;

  constructor(open: (listener: ProcessListener) => Promise<ProcessInput>) {
    this.#open = open;
  }

  /** The last 4000 characters the process wrote on stderr, to explain a crash. */
  get errorTail(): string {
    return this.#errorTail;
  }

  async start(): Promise<void> {
    if (this.#started) {
      throw new Error(
        "ProcessTransport: already started; create a new transport instead.",
      );
    }
    this.#started = true;
    this.#input = await this.#open({
      output: (data) => this.#receive(data),
      errorOutput: (text) => this.#keepErrorText(text),
      closed: () => this.#finish(),
    });
    if (this.#closed) this.#input.close();
  }

  async send(message: JSONRPCMessage): Promise<void> {
    if (this.#closed) {
      throw new Error("ProcessTransport: cannot send after close().");
    }
    if (!this.#input) {
      throw new Error(
        "ProcessTransport: cannot send before the process is joined.",
      );
    }
    this.#input.write(new TextEncoder().encode(serializeMessage(message)));
  }

  async close(): Promise<void> {
    if (this.#closed) return;
    this.#closed = true;
    this.#input?.close();
    this.#finish();
  }

  #receive(data: Uint8Array<ArrayBuffer>): void {
    try {
      this.#readBuffer.append(Buffer.from(data));
    } catch (error) {
      this.#report(error);
      return;
    }
    for (;;) {
      let message: JSONRPCMessage | null;
      try {
        message = this.#readBuffer.readMessage();
      } catch (error) {
        this.#report(error);
        continue;
      }
      if (message === null) return;
      this.onmessage?.(message);
    }
  }

  #keepErrorText(text: string): void {
    this.#errorTail = (this.#errorTail + text).slice(-ERROR_TAIL_LENGTH);
  }

  #report(error: unknown): void {
    this.onerror?.(error instanceof Error ? error : new Error(String(error)));
  }

  #finish(): void {
    if (this.#finished) return;
    this.#finished = true;
    this.#closed = true;
    this.onclose?.();
  }
}
