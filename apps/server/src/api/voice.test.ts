import {
  providerSchema,
  transcriptSchema,
  voiceProviderSchema,
  workspaceSchema,
} from "@chagent/shared";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
} from "vitest";
import { provider, workspace } from "../db/schema.ts";
import { createSignedInApp } from "./testing.ts";
import { voiceAudioMaxBytes } from "./voice.ts";
import {
  apiKey,
  elevenLabsText,
  openAiText,
  refusedKey,
  speech,
  startVoiceProvider,
  voices,
} from "./voice-test-server.ts";

type Fake = Awaited<ReturnType<typeof startVoiceProvider>>;
let fake: Fake;
let server: Awaited<ReturnType<typeof createSignedInApp>>;

beforeAll(async () => {
  fake = await startVoiceProvider();
});

afterAll(async () => {
  await fake.close();
});

beforeEach(async () => {
  server = await createSignedInApp();
});

afterEach(async () => {
  await server.cleanup();
});

async function createWorkspace(): Promise<string> {
  const response = await server.browser.post("/api/workspaces", {
    name: "Maison",
    icon: "M",
    locale: "fr",
    timezone: "Europe/Paris",
  });
  return workspaceSchema.parse(await response.json()).id;
}

function insertProvider(
  workspaceId: string,
  id: string,
  preset: string,
  key?: string,
): string {
  const apiKeyRef =
    key === undefined
      ? null
      : server.vault.set(workspaceId, `provider_${id}`, key);
  server.db
    .insert(provider)
    .values({
      id,
      workspaceId,
      preset,
      name: id,
      baseUrl: fake.baseUrl,
      apiKeyRef,
    })
    .run();
  return id;
}

/** Sends ElevenLabs' fixed address to the local fake provider. */
function redirectElevenLabs(): () => void {
  const real = globalThis.fetch;
  const redirect: typeof fetch = (input, init) => {
    const url = new URL(
      input instanceof Request ? input.url : input.toString(),
    );
    if (url.hostname !== "api.elevenlabs.io") return real(input, init);
    const target = new URL(
      `${url.pathname.replace(/^\/v1/, "")}${url.search}`,
      fake.baseUrl,
    );
    return real(target, init);
  };
  globalThis.fetch = redirect;
  return () => {
    globalThis.fetch = real;
  };
}

test("adds an ElevenLabs provider only once its key passes /voices", async () => {
  const workspaceId = await createWorkspace();
  const restore = redirectElevenLabs();
  try {
    fake.seen.length = 0;
    const refused = await server.browser.post(
      `/api/workspaces/${workspaceId}/providers`,
      { preset: "elevenlabs", name: "voice", apiKey: refusedKey },
    );
    expect(refused.status).toBe(422);
    expect(await refused.json()).toMatchObject({ code: "PROVIDER_REJECTED" });
    expect(fake.seen.map((request) => request.url)).toContain("/voices");
    expect(server.db.select().from(provider).all()).toHaveLength(0);

    const created = await server.browser.post(
      `/api/workspaces/${workspaceId}/providers`,
      { preset: "elevenlabs", name: "voice", apiKey },
    );
    expect(created.status).toBe(201);
    expect(providerSchema.parse(await created.json())).toMatchObject({
      preset: "elevenlabs",
      name: "voice",
    });
  } finally {
    restore();
  }
});

test("lists voice providers with their models and voices", async () => {
  const workspaceId = await createWorkspace();
  const openai = insertProvider(workspaceId, "openai-voice", "openai", apiKey);
  const elevenlabs = insertProvider(
    workspaceId,
    "eleven-voice",
    "elevenlabs",
    apiKey,
  );
  insertProvider(workspaceId, "chat", "opencode-go");

  const listed = await server.browser.get(
    `/api/workspaces/${workspaceId}/voice/providers`,
  );
  expect(listed.status).toBe(200);
  const providers = voiceProviderSchema.array().parse(await listed.json());
  expect(providers.map((item) => item.providerId).sort()).toEqual([
    elevenlabs,
    openai,
  ]);
  expect(providers.find((item) => item.providerId === openai)).toMatchObject({
    preset: "openai",
    dictationModels: [
      "gpt-4o-transcribe",
      "gpt-4o-mini-transcribe",
      "whisper-1",
    ],
    readingModels: ["gpt-4o-mini-tts", "tts-1", "tts-1-hd"],
  });
  expect(providers.find((item) => item.providerId === elevenlabs)).toEqual({
    providerId: elevenlabs,
    name: "eleven-voice",
    preset: "elevenlabs",
    dictationModels: ["scribe_v2", "scribe_v1"],
    readingModels: ["eleven_multilingual_v2", "eleven_flash_v2_5", "eleven_v3"],
    voices: voices.map((voice) => ({
      id: voice.voice_id,
      name: voice.name,
    })),
  });
});

test("keeps the other providers when ElevenLabs voices fail", async () => {
  const workspaceId = await createWorkspace();
  const elevenlabs = insertProvider(
    workspaceId,
    "eleven-voice",
    "elevenlabs",
    refusedKey,
  );
  insertProvider(workspaceId, "openai-voice", "openai", apiKey);

  const listed = await server.browser.get(
    `/api/workspaces/${workspaceId}/voice/providers`,
  );
  expect(listed.status).toBe(200);
  const providers = voiceProviderSchema.array().parse(await listed.json());
  expect(providers).toHaveLength(2);
  expect(
    providers.find((item) => item.providerId === elevenlabs)?.voices,
  ).toEqual([]);
});

test.each([
  ["openai", "/audio/transcriptions", "gpt-4o-transcribe", openAiText],
  ["elevenlabs", "/speech-to-text", "scribe_v2", elevenLabsText],
] as const)("transcribes through %s", async (preset, path, model, text) => {
  const workspaceId = await createWorkspace();
  const providerId = insertProvider(
    workspaceId,
    `voice-${preset}`,
    preset,
    apiKey,
  );
  fake.seen.length = 0;
  const response = await server.browser.get(
    `/api/workspaces/${workspaceId}/voice/transcribe?providerId=${providerId}&model=${model}&language=fr`,
    {
      method: "POST",
      headers: { "content-type": "audio/wav" },
      body: speech,
    },
  );
  expect(response.status).toBe(200);
  expect(transcriptSchema.parse(await response.json())).toEqual({ text });
  expect(fake.seen.map((request) => request.url)).toContain(path);
  expect(fake.seen.every((request) => request.bytes > 0)).toBe(true);
  expect(fake.seen.every((request) => request.agent === "chagent")).toBe(true);
});

test.each([
  ["openai", "/audio/speech", "gpt-4o-mini-tts", "alloy"],
  [
    "elevenlabs",
    "/text-to-speech/voice-1",
    "eleven_multilingual_v2",
    "voice-1",
  ],
] as const)("speaks through %s", async (preset, path, model, voice) => {
  const workspaceId = await createWorkspace();
  const providerId = insertProvider(
    workspaceId,
    `speak-${preset}`,
    preset,
    apiKey,
  );
  fake.seen.length = 0;
  const response = await server.browser.post(
    `/api/workspaces/${workspaceId}/voice/speak`,
    { providerId, model, voice, text: "Bonjour" },
  );
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toBe("audio/mpeg");
  expect(new Uint8Array(await response.arrayBuffer())).toEqual(speech);
  expect(fake.seen.map((request) => request.url)).toContain(path);
});

test("refuses a recording over the size limit", async () => {
  const workspaceId = await createWorkspace();
  const providerId = insertProvider(
    workspaceId,
    "openai-voice",
    "openai",
    apiKey,
  );
  const response = await server.browser.get(
    `/api/workspaces/${workspaceId}/voice/transcribe?providerId=${providerId}&model=whisper-1`,
    {
      method: "POST",
      headers: { "content-type": "audio/wav" },
      body: new Uint8Array(voiceAudioMaxBytes + 1),
    },
  );
  expect(response.status).toBe(413);
  expect(await response.json()).toMatchObject({ code: "AUDIO_TOO_LARGE" });
});

test("hides the voice routes from a workspace's outsiders", async () => {
  server.db
    .insert(workspace)
    .values({
      id: "other",
      name: "Autre",
      icon: "A",
      locale: "fr",
      timezone: "UTC",
      createdAt: new Date(),
    })
    .run();
  const response = await server.browser.get(
    "/api/workspaces/other/voice/providers",
  );
  expect(response.status).toBe(404);
  expect(await response.json()).toMatchObject({ code: "NOT_FOUND" });
});
