import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";

export const apiKey = "sk-voice-secret";
export const refusedKey = "sk-voice-refused";
export const openAiText = "Bonjour OpenAI";
export const elevenLabsText = "Bonjour ElevenLabs";
export const speech = new Uint8Array([0x49, 0x44, 0x33, 0x04, 0x00, 0x00]);
export const voices = [
  { voice_id: "voice-1", name: "Voix Une" },
  { voice_id: "voice-2", name: "Voix Deux" },
];

export type SeenRequest = { url: string; agent: string; bytes: number };

function pathOf(request: IncomingMessage): string {
  return new URL(request.url ?? "/", "http://fake").pathname;
}

function replyJson(
  response: ServerResponse,
  status: number,
  body: unknown,
): void {
  response.writeHead(status, { "content-type": "application/json" });
  response.end(JSON.stringify(body));
}

function replyAudio(response: ServerResponse): void {
  response.writeHead(200, { "content-type": "audio/mpeg" });
  response.end(Buffer.from(speech));
}

const unauthorized = { detail: { message: "unauthorized" } };

/** What the fake answers at a path, given whether the key came the right way. */
function route(url: string, bearer: boolean, xi: boolean) {
  const routes: Record<string, [boolean, unknown]> = {
    "/voices": [xi, { voices }],
    "/audio/transcriptions": [bearer, { text: openAiText }],
    "/audio/speech": [bearer, "audio"],
    "/speech-to-text": [
      xi,
      { text: elevenLabsText, language_code: "fr", language_probability: 1 },
    ],
    "/text-to-speech/voice-1": [xi, "audio"],
  };
  return routes[url];
}

function answer(request: IncomingMessage, response: ServerResponse): void {
  const found = route(
    pathOf(request),
    request.headers.authorization === `Bearer ${apiKey}`,
    request.headers["xi-api-key"] === apiKey,
  );
  if (found === undefined) response.writeHead(404).end();
  else if (!found[0]) replyJson(response, 401, unauthorized);
  else if (found[1] === "audio") replyAudio(response);
  else replyJson(response, 200, found[1]);
}

/** A provider answering OpenAI's and ElevenLabs' voice routes, on this machine. */
export async function startVoiceProvider(): Promise<{
  baseUrl: string;
  seen: SeenRequest[];
  close: () => Promise<void>;
}> {
  const seen: SeenRequest[] = [];
  const server = createServer((request, response) => {
    let bytes = 0;
    request.on("data", (chunk: Buffer) => {
      bytes += chunk.length;
    });
    request.on("end", () => {
      seen.push({
        url: pathOf(request),
        agent: String(request.headers["user-agent"] ?? ""),
        bytes,
      });
      answer(request, response);
    });
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("Listen for the fake provider on a TCP port.");
  }
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    seen,
    close: () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}
